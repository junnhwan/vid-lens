package investigator

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"vidlens/internal/domain"
	"vidlens/internal/media"
)

// A malformed response should not force all subsequent successful writes to
// keep using the small recovery workspace. This reproduces a real V8 trace.
func TestCurrentDeliveryRecoveryEndsAfterSuccessfulWrite(t *testing.T) {
	s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{
		ReviewRevision: domain.CurrentArticleDelivery,
		Failures:       map[string]int{"author_envelope": 1},
		Feedback:       json.RawMessage(`{"failure":"envelope"}`),
	}}}
	if !s.deliveryRecovering() {
		t.Fatal("malformed output must activate recovery")
	}
	s.cp.ArticleLoop.Feedback = json.RawMessage(`{"receipt":{"accepted":["section-1"]}}`)
	if s.deliveryRecovering() {
		t.Fatal("a successful save left later calls permanently in recovery")
	}
}

func TestV8RecoveryBehaviorRemainsFrozen(t *testing.T) {
	s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{
		ReviewRevision: domain.ArticleDeliveryV8,
		Failures:       map[string]int{"author_envelope": 1},
		Feedback:       json.RawMessage(`{"receipt":{"accepted":["section-1"]}}`),
	}}}
	if !s.deliveryRecovering() {
		t.Fatal("older admitted V8 runs must retain their recovery behavior")
	}
}

func TestCompletenessLookaheadPreservesSourceBounds(t *testing.T) {
	base := media.Window{StartMS: 100000, EndMS: 155000, Count: 3, Mode: "targeted"}
	got, added := deliveryCompletenessWindow(base, "看清完整的六项能力", 240000)
	if added != 30000 || got.EndMS != 185000 || got.StartMS != 125000 || got.EndMS-got.StartMS > 60000 {
		t.Fatalf("lookahead not bounded: %+v, added=%d", got, added)
	}
	for _, question := range []string{"查看左侧标题", ""} {
		got, added = deliveryCompletenessWindow(base, question, 240000)
		if got.StartMS != base.StartMS || got.EndMS != base.EndMS || added != 0 {
			t.Fatalf("ordinary target was shifted: %+v, added=%d", got, added)
		}
	}
	base.Count = 1
	got, added = deliveryCompletenessWindow(base, "完整清单", 240000)
	if got.EndMS != base.EndMS || added != 0 {
		t.Fatalf("single candidate must not replace the target with a later window: %+v", got)
	}
}

func TestConservativeCaptionPreservesOrdinaryDescription(t *testing.T) {
	plain := "课件列出五项能力，第六项尚未显示。"
	if got := deliveryConservativeCaption(plain); got != plain {
		t.Fatalf("ordinary supported caption changed: %q", got)
	}
}

func TestWritingBatchAdaptsToAvailableOutput(t *testing.T) {
	for _, tc := range []struct{ tokens, want int }{{1000, 1}, {4096, 1}, {8192, 3}, {10000, 4}, {50000, 4}} {
		if got := deliveryBatchTarget(tc.tokens); got != tc.want {
			t.Fatalf("output budget %d: got %d, want %d", tc.tokens, got, tc.want)
		}
	}
}

// The actual course asked for a complete list in a window ending at 34:50,
// while the final item appeared shortly afterwards. Reproduce that boundary
// with an actual decoded synthetic video and verify the original request is
// still reported separately from the bounded search extension.
func TestCurrentDeliveryCanLookPastIncompleteSlideWindow(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	ctx := context.Background()
	s.snapshot.DurationMS = 6000
	if _, err := s.engine.Store.Pool.Exec(ctx, "UPDATE source_snapshots SET duration_ms=6000 WHERE id=$1", s.snapshot.ID); err != nil {
		t.Fatal(err)
	}
	visualVideo(t, s)
	s.cp.ArticleLoop.Visual.Timeline = &media.VisualTimeline{DurationMS: 6000}
	r, err := s.captureDeliveryVisual(ctx, "bounded-lookahead", deliveryVisualRequest{
		Key: "complete-list", Question: "看清完整清单的所有项目", StartMS: 0, EndMS: 3000, Count: 3,
	}, false)
	if err != nil || r.Status != "captured" || len(r.Frames) == 0 {
		t.Fatalf("capture failed: %+v %v", r, err)
	}
	if r.RequestedRange == nil || r.RequestedRange.EndMS != 3000 {
		t.Fatalf("lost requested range: %+v", r.RequestedRange)
	}
	for _, id := range r.Frames {
		a, err := s.engine.Store.Asset(ctx, id)
		if err != nil || a.TimeMS == nil {
			t.Fatalf("missing decoded time: %+v %v", a, err)
		}
		if *a.TimeMS >= 3000 {
			return
		}
	}
	t.Fatalf("all returned frames are before the requested boundary: %+v", r.Window)
}

// This caption is from the course run: the cache is a side branch, not a
// guaranteed consecutive step on the route to the output tokens.
func TestCurrentDeliveryCaptionDoesNotPublishUnverifiedArrowChain(t *testing.T) {
	s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: domain.CurrentArticleDelivery}}}
	catalog := map[string]domain.Citation{"f1": {ID: "f1", Kind: "video_frame", FrameID: "actual-frame"}}
	input := loopSection{Title: "推理", Content: []loopContent{{Figure: &loopFigure{
		Frames: []string{"f1"}, Caption: "课件「LM inference」：下方流程图为 Requests → Route → Compute → KV cache → Tokens；页码 29",
		VisibleFacts: []string{"画面包含推理流程图"},
	}}}}
	got := s.deliverySection(input, catalog)
	if len(got.Content) != 1 || got.Content[0].Figure == nil {
		t.Fatal("safe figure was unexpectedly dropped")
	}
	caption := got.Content[0].Figure.Caption
	if strings.Contains(caption, "Compute → KV cache → Tokens") {
		t.Fatalf("unverified chain remains in published caption: %s", caption)
	}
	if !strings.Contains(caption, "LM inference") {
		t.Fatalf("useful title was lost: %s", caption)
	}
}

func TestCurrentDeliveryCaptionGuardAlsoCoversFigurePlacements(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	ctx := context.Background()
	assets, err := s.engine.Store.RunFrames(ctx, s.claim.Run.ID)
	if err != nil || len(assets) == 0 || assets[0].TimeMS == nil {
		t.Fatalf("fixture frame unavailable: %+v %v", assets, err)
	}
	a := assets[0]
	s.cp.ArticleLoop.SeenFrames = []string{a.ID}
	catalog := map[string]domain.Citation{"f1": {ID: "f1", Kind: "video_frame", Label: "视频画面", SnapshotID: s.snapshot.ID, FrameID: a.ID, TimeMS: a.TimeMS}}
	draft := articleLoopDraft{Article: domain.Article{Sections: []domain.Section{{ID: "s1", Title: "推理"}}, Citations: map[string]domain.Citation{}}, Notes: map[string]loopFrameNote{}}
	receipt := &loopReceipt{Created: map[string]string{}}
	err = s.placeDeliveryFigures(ctx, &draft, []deliveryFigurePlacement{{SectionID: "s1", Figure: loopFigure{
		Frames: []string{"f1"}, Caption: "LM inference：Compute → KV cache → Tokens", VisibleFacts: []string{"流程图"},
	}}}, receipt, catalog)
	if err != nil || len(draft.Article.Sections[0].Blocks) != 1 {
		t.Fatalf("figure placement failed: %+v %v", receipt, err)
	}
	if caption := draft.Article.Sections[0].Blocks[0].Caption; strings.Contains(caption, "Compute → KV cache") || !strings.Contains(caption, "LM inference") {
		t.Fatalf("unsafe placement caption: %q", caption)
	}
}
