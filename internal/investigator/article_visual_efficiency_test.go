package investigator

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/cloudwego/eino/schema"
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

func TestSingleCompletenessKeepsOriginalAndLooksPastEnd(t *testing.T) {
	original := media.Window{StartMS: 3552000, EndMS: 3565000, Count: 1, Mode: "targeted"}
	expanded, added := deliverySingleCompletenessWindow(original, "查看学习目标的完整列表", 4072000)
	if added != 30000 || expanded.StartMS != original.StartMS || expanded.EndMS != 3595000 || expanded.Count != 2 {
		t.Fatalf("single-frame completeness did not retain the target and add a bounded candidate: %+v, added=%d", expanded, added)
	}
	cues := []media.VisualCue{
		{TimeMS: 3553020, Reason: "scene", ChangeScore: 4, OCR: "learning objectives"},
		{TimeMS: 3581750, Reason: "scene", ChangeScore: 2.778},
	}
	times := deliverySingleCompletenessTimes(cues, original, expanded, "learning objectives 完整列表")
	if len(times) != 2 || times[0] < original.StartMS || times[0] >= original.EndMS || times[1] < original.EndMS || times[1] >= 3581750 {
		t.Fatalf("expected original and later pre-cut candidates, got %v", times)
	}
	if plain, added := deliverySingleCompletenessWindow(original, "查看标题", 4072000); added != 0 || plain.StartMS != original.StartMS || plain.EndMS != original.EndMS || plain.Count != original.Count {
		t.Fatalf("ordinary single-frame request changed: %+v added=%d", plain, added)
	}
	nearEnd := media.Window{StartMS: 4015000, EndMS: 4071000, Count: 1}
	if got, added := deliverySingleCompletenessWindow(nearEnd, "完整列表", 4072000); added != 0 || got.Count != 1 {
		t.Fatalf("tiny follow-up near end should not add a candidate: %+v added=%d", got, added)
	}
	if times := deliverySingleCompletenessTimes([]media.VisualCue{{TimeMS: 3565500, Reason: "scene"}}, original, expanded, "完整列表"); len(times) != 1 {
		t.Fatalf("immediate cut should not invent a later same-page candidate: %v", times)
	}
}

func TestNumberedListGoalComparesLaterBeforeCut(t *testing.T) {
	question := "想看清学习目标幻灯片上的五条目标及配图"
	if !deliveryListGoal(question) || !deliveryListGoal("查看 the list of goals") {
		t.Fatal("a numbered list or explicit list did not activate completeness")
	}
	if deliveryWantsComplete(question) {
		t.Fatal("older revisions must not change their keyword policy")
	}
	if deliveryListGoal("查看两分钟处的讲师画面") {
		t.Fatal("a time reference should not activate list completeness")
	}
	original := media.Window{StartMS: 3525000, EndMS: 3580000, Count: 2, Mode: "targeted"}
	expanded := media.Window{StartMS: 3550000, EndMS: 3610000, Count: 2, Mode: "targeted"}
	cues := []media.VisualCue{
		{TimeMS: 3553020, Reason: "scene", ChangeScore: 3.291, OCR: "学习目标 五条目标"},
		{TimeMS: 3560250, Reason: "subtle_change", ChangeScore: 1.051},
		{TimeMS: 3581750, Reason: "scene", ChangeScore: 2.778},
	}
	times := deliveryListComparisonTimes(cues, original, expanded, question)
	if len(times) != 2 || times[0] < expanded.StartMS || times[0] >= original.EndMS || times[1] < original.EndMS || times[1] >= 3581750 {
		t.Fatalf("expected a relevant original and later pre-cut candidate: %v", times)
	}
	cues = append(cues, media.VisualCue{TimeMS: 3565000, Reason: "scene", ChangeScore: 4})
	times = deliveryListComparisonTimes(cues, original, expanded, question)
	if len(times) != 2 || times[1] >= 3565000 {
		t.Fatalf("later candidate crossed a detected cut: %v", times)
	}
}

func TestFirstOverviewCoversVideoBeforeEarlyFinish(t *testing.T) {
	var records []deliveryVisualRecord
	var frames []string
	for i := 0; i < 8; i++ {
		id := fmt.Sprintf("base-%d", i)
		frames = append(frames, id)
		records = append(records, deliveryVisualRecord{Overview: true, Goal: fmt.Sprintf("overview:%d", i), Window: media.Window{StartMS: int64(i * 1000)}, Frames: []string{id}})
		if i == 0 || i == 2 || i == 4 || i == 5 {
			later := fmt.Sprintf("later-%d", i)
			frames = append(frames, later)
			records = append(records, deliveryVisualRecord{Overview: true, Goal: fmt.Sprintf("overview-followup:%d", i), Window: media.Window{StartMS: int64(i*1000 + 500)}, Frames: []string{later}})
		}
	}
	got := deliverySpreadFirstOverview(records, frames)
	want := []string{"later-0", "base-2", "later-2", "later-5", "base-7"}
	if len(got) != len(frames) || !slices.Equal(got[:5], want) {
		t.Fatalf("first model input does not cover start/middle/end with a pair: got=%v want_prefix=%v", got, want)
	}
	for _, id := range frames {
		if !slices.Contains(got, id) {
			t.Fatalf("remaining overview was lost: %s", id)
		}
	}
	later := deliveryFinalOverviewFrames(records, frames, want)
	if !slices.Equal(later, []string{"base-1", "base-3", "base-4", "later-4", "base-6"}) {
		t.Fatalf("later visual pass did not use untouched video regions: %v", later)
	}
	if more := deliveryFinalOverviewFrames(records, frames, frames); len(more) != 0 {
		t.Fatalf("fully seen overview must stop, got %v", more)
	}
}

func TestSingleCompletenessPairUsesCurrentPolicyOnly(t *testing.T) {
	s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{
		ReviewRevision: domain.ArticleDeliveryV11,
		Visual:         deliveryVisualState{Records: []deliveryVisualRecord{{LookaheadMS: 30000, Frames: []string{"before", "after"}}}},
	}}}
	if s.deliverySingleCompleteness() || s.deliveryFramesArePaired("before", "after") {
		t.Fatal("V11 behavior must stay frozen")
	}
	s.cp.ArticleLoop.ReviewRevision = domain.CurrentArticleDelivery
	if !s.deliverySingleCompleteness() || !s.deliveryFramesArePaired("before", "after") {
		t.Fatal("new policy failed to keep the follow-up with its original")
	}
}

func TestConservativeCaptionPreservesOrdinaryDescription(t *testing.T) {
	plain := "课件列出五项能力，第六项尚未显示。"
	if got := deliveryConservativeCaption(plain); got != plain {
		t.Fatalf("ordinary supported caption changed: %q", got)
	}
}

func TestCaptionGuardKeepsVisibleContextFromCourseCaption(t *testing.T) {
	original := "“LM inference”一页把推理系统的共享功能与示例软件并列，并用一条 Requests → Route → Compute → KV cache → Tokens 的流水线示意服务过程。"
	got := deliveryConservativeCaptionWithContext(original)
	if !strings.Contains(got, "LM inference") || !strings.Contains(got, "共享功能") || strings.Contains(got, "→") {
		t.Fatalf("expected useful visible context without the unverified chain: %q", got)
	}
	catalog := map[string]domain.Citation{"f1": {ID: "f1", Kind: "video_frame", FrameID: "actual-frame"}}
	section := loopSection{Title: "推理", Content: []loopContent{{Figure: &loopFigure{Frames: []string{"f1"}, Caption: original, VisibleFacts: []string{"流程图"}}}}}
	newSession := &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: domain.CurrentArticleDelivery}}}
	newCaption := newSession.deliverySection(section, catalog).Content[0].Figure.Caption
	if !strings.Contains(newCaption, "LM inference") || strings.Contains(newCaption, "→") {
		t.Fatalf("current section path lost safe context: %q", newCaption)
	}
	oldSession := &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: domain.ArticleDeliveryV12}}}
	if old := oldSession.deliverySection(section, catalog).Content[0].Figure.Caption; strings.Contains(old, "LM inference") {
		t.Fatalf("V12 caption behavior must remain frozen: %q", old)
	}
}

func TestWritingBatchAdaptsToAvailableOutput(t *testing.T) {
	for _, tc := range []struct{ tokens, want int }{{1000, 1}, {4096, 1}, {8192, 3}, {10000, 4}, {50000, 4}} {
		if got := deliveryBatchTarget(tc.tokens); got != tc.want {
			t.Fatalf("output budget %d: got %d, want %d", tc.tokens, got, tc.want)
		}
	}
}

func TestOverviewFollowupFindsLaterStateWithoutCrossingCut(t *testing.T) {
	cues := []media.VisualCue{
		{TimeMS: 2712460, Reason: "subtle_change", ChangeScore: 1.375},
		{TimeMS: 2715188, Reason: "periodic"},
		{TimeMS: 2757605, Reason: "periodic"},
	}
	got, ok := deliveryOverviewFollowup(cues, 2712460, 2545000, 3054000)
	if !ok || got != 2757605 {
		t.Fatalf("missing later overview for course slide: %d %v", got, ok)
	}
	cues = append(cues, media.VisualCue{TimeMS: 2730000, Reason: "scene", ChangeScore: 5})
	if _, ok = deliveryOverviewFollowup(cues, 2712460, 2545000, 3054000); ok {
		t.Fatal("must not assume a later periodic frame matches across a strong cut")
	}
	cues = cues[:3]
	cues[0].OCR = "readable known content"
	if _, ok = deliveryOverviewFollowup(cues, 2712460, 2545000, 3054000); ok {
		t.Fatal("already sampled overview should not automatically spend another frame")
	}
}

func TestOverviewFollowupFindsProgressiveOCRScene(t *testing.T) {
	cues := []media.VisualCue{
		{TimeMS: 1333140, Reason: "scene", ChangeScore: 2.44, OCR: "Tool calls and results Tool call", OCRStatus: "complete"},
		{TimeMS: 1357844, Reason: "periodic"},
	}
	if _, ok := deliveryOverviewFollowup(cues, 1333140, 1018000, 1527000); ok {
		t.Fatal("old policy must retain its original eligibility")
	}
	if got, ok := deliveryOverviewFollowupExpanded(cues, 1333140, 1018000, 1527000); !ok || got != 1357844 {
		t.Fatalf("missed an OCR-sampled scene's possible later state: %d %v", got, ok)
	}
	cues = append(cues, media.VisualCue{TimeMS: 1340000, Reason: "scene", ChangeScore: 4})
	if _, ok := deliveryOverviewFollowupExpanded(cues, 1333140, 1018000, 1527000); ok {
		t.Fatal("must not cross a detected cut")
	}
}

func TestOverviewPairFitsSameModelInput(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	ctx := context.Background()
	assets, err := s.engine.Store.RunFrames(ctx, s.claim.Run.ID)
	if err != nil || len(assets) == 0 {
		t.Fatalf("fixture frame unavailable: %v", err)
	}
	seed := assets[0]
	pixels, err := os.ReadFile(filepath.Join(s.engine.Config.DataDir, seed.StorageKey))
	if err != nil {
		t.Fatal(err)
	}
	ids := []string{seed.ID}
	for i := 0; i < 5; i++ {
		a := seed
		a.ID, a.StorageKey = domain.ID(), domain.ID()+".jpg"
		if err := os.WriteFile(filepath.Join(s.engine.Config.DataDir, a.StorageKey), pixels, 0600); err != nil {
			t.Fatal(err)
		}
		if err := s.engine.Store.AddAsset(ctx, s.claim, a); err != nil {
			t.Fatal(err)
		}
		ids = append(ids, a.ID)
	}
	s.cp.ArticleLoop.Visual.Records = []deliveryVisualRecord{
		{Overview: true, Goal: "overview:3", Frames: []string{ids[4]}},
		{Overview: true, Goal: "overview-followup:3", Frames: []string{ids[5]}},
	}
	first := articleLoopCall{Frames: append([]string{}, ids...)}
	if err := s.deliveryVisualFramesForCall(ctx, &first); err != nil || len(first.Frames) != 4 {
		t.Fatalf("first call split a pair: %+v %v", first.Frames, err)
	}
	second := articleLoopCall{Frames: append([]string{}, ids[4:]...)}
	if err := s.deliveryVisualFramesForCall(ctx, &second); err != nil || len(second.Frames) != 2 || second.Frames[0] != ids[4] || second.Frames[1] != ids[5] {
		t.Fatalf("second call lost paired pixels: %+v %v", second.Frames, err)
	}
	s.cp.ArticleLoop.Visual.Records = []deliveryVisualRecord{{LookaheadMS: 30000, Frames: []string{ids[4], ids[5]}}}
	targeted := articleLoopCall{Frames: append([]string{}, ids...)}
	if err := s.deliveryVisualFramesForCall(ctx, &targeted); err != nil || len(targeted.Frames) != 4 {
		t.Fatalf("first call split a targeted pair: %+v %v", targeted.Frames, err)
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

func TestSingleCompletenessCaptureAndBudgetFallback(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	ctx := context.Background()
	s.snapshot.DurationMS = 6000
	if _, err := s.engine.Store.Pool.Exec(ctx, "UPDATE source_snapshots SET duration_ms=6000 WHERE id=$1", s.snapshot.ID); err != nil {
		t.Fatal(err)
	}
	visualVideo(t, s)
	s.cp.ArticleLoop.Visual.Timeline = &media.VisualTimeline{DurationMS: 6000}
	req := deliveryVisualRequest{Key: "complete", Question: "查看完整列表", StartMS: 0, EndMS: 2000, Count: 1}
	r, err := s.captureDeliveryVisual(ctx, "single-complete", req, false)
	if err != nil || r.Status != "captured" || len(r.Frames) != 2 || r.ChargedFrames != 2 || r.LookaheadMS == 0 {
		t.Fatalf("single completeness capture failed: %+v %v", r, err)
	}
	for i, id := range r.Frames {
		a, e := s.engine.Store.Asset(ctx, id)
		if e != nil || a.TimeMS == nil || (i == 0 && *a.TimeMS >= req.EndMS) || (i == 1 && *a.TimeMS < req.EndMS) {
			t.Fatalf("incorrect actual decoded time for candidate %d: %+v %v", i, a, e)
		}
	}
	// Only one capture frame remains; the original request must still work.
	s.cp.ArticleLoop.Visual.Records = append(s.cp.ArticleLoop.Visual.Records, deliveryVisualRecord{Attempted: true, ChargedFrames: 21})
	req.Key, req.StartMS, req.EndMS = "budget", 100, 2100
	fallback, err := s.captureDeliveryVisual(ctx, "single-budget", req, false)
	if err != nil || fallback.Status != "captured" || len(fallback.Frames) != 1 || fallback.ChargedFrames != 1 || fallback.LookaheadMS != 0 {
		t.Fatalf("optional follow-up consumed the remaining original frame: %+v %v", fallback, err)
	}
}

func TestNumberedListCaptureKeepsPriorPolicyFrozen(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	ctx := context.Background()
	s.snapshot.DurationMS = 6000
	if _, err := s.engine.Store.Pool.Exec(ctx, "UPDATE source_snapshots SET duration_ms=6000 WHERE id=$1", s.snapshot.ID); err != nil {
		t.Fatal(err)
	}
	visualVideo(t, s)
	s.cp.ArticleLoop.Visual.Timeline = &media.VisualTimeline{DurationMS: 6000}
	req := deliveryVisualRequest{Key: "goals", Question: "查看五条学习目标", StartMS: 0, EndMS: 3000, Count: 2}
	r, err := s.captureDeliveryVisual(ctx, "new-list", req, false)
	if err != nil || r.Status != "captured" || r.LookaheadMS != 3000 || len(r.Frames) != 2 || r.RequestedRange.EndMS != req.EndMS {
		t.Fatalf("numbered list was not followed up: %+v %v", r, err)
	}
	s.cp.ArticleLoop.ReviewRevision = domain.ArticleDeliveryV13
	req.Key = "old-goals"
	old, err := s.captureDeliveryVisual(ctx, "old-list", req, false)
	if err != nil || old.Status != "captured" || old.LookaheadMS != 0 || old.Window.EndMS != req.EndMS {
		t.Fatalf("V13 list sampling changed: %+v %v", old, err)
	}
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

func TestCurrentDeliveryCaptionDoesNotPublishUnverifiedNarratedChain(t *testing.T) {
	s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: domain.CurrentArticleDelivery}}}
	catalog := map[string]domain.Citation{"f1": {ID: "f1", Kind: "video_frame", FrameID: "actual-frame"}}
	input := loopSection{Title: "推理", Content: []loopContent{{Figure: &loopFigure{
		Frames: []string{"f1"}, Caption: "「LM inference」页：请求依次经过 Route、Compute、KV cache 后产出 token，要点是可靠服务生成并批处理、复用 KV 缓存。",
		VisibleFacts: []string{"画面包含推理流程图"},
	}}}}
	got := s.deliverySection(input, catalog)
	caption := got.Content[0].Figure.Caption
	if strings.Contains(caption, "依次经过") || !strings.Contains(caption, "LM inference") || !strings.Contains(caption, "可靠服务") {
		t.Fatalf("unsafe narration or lost supported content: %q", caption)
	}
}

func TestCurrentDeliverySalvagesOnlyRedundantContainerFields(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	s.cp.ArticleLoop.ReadSources = s.loopAllSourceAliases()
	raw := `{"expected_version":0,"sections":[` +
		`{"key":"table","title":"表格","content":[{"table":{"columns":["要点"],"rows":[{"cells":["原文事实"],"sources":["t1"]}],"ordered":false},"sources":["t1"]}]},` +
		`{"key":"list","title":"列表","content":[{"list":{"ordered":false,"items":[{"text":"另一原文事实","sources":["t2"]}],"sources":["t2"]}}]}]}`
	msg := &schema.Message{ToolCalls: []schema.ToolCall{{Function: schema.FunctionCall{Name: loopSaveTool, Arguments: raw}}}}
	progress, err := s.applyLoopResponse(context.Background(), articleLoopCall{Mode: "author", Slot: 0}, msg)
	if err != nil || !progress {
		t.Fatalf("redundant fields caused a full retry: progress=%v err=%v feedback=%s", progress, err, s.cp.ArticleLoop.Feedback)
	}
	_, draft, err := s.loadLoopDraft(context.Background())
	if err != nil || len(draft.Article.Sections) != 2 {
		t.Fatalf("valid cited sections were lost: %d %v", len(draft.Article.Sections), err)
	}
}

func TestCurrentDeliveryAcceptsOnlyIdenticalDuplicateDisplayMetadata(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	s.cp.ArticleLoop.ReadSources = s.loopAllSourceAliases()
	raw := `{"activity_title":"保存","activity_title":"保存","expected_version":0,"sections":[{"key":"one","title":"正文","content":[{"text":"来源事实。","sources":["t1"]}]}]}`
	msg := &schema.Message{ToolCalls: []schema.ToolCall{{Function: schema.FunctionCall{Name: loopSaveTool, Arguments: raw}}}}
	progress, err := s.applyLoopResponse(context.Background(), articleLoopCall{Mode: "author", Slot: 0}, msg)
	if err != nil || !progress {
		t.Fatalf("identical display metadata caused a retry: progress=%v err=%v feedback=%s", progress, err, s.cp.ArticleLoop.Feedback)
	}
}

func TestCurrentDeliveryKeepsProseWhenOrderOnlyMapIsIncomplete(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	s.cp.ArticleLoop.ReadSources = s.loopAllSourceAliases()
	in := visualTextWrite()
	in.Finish = false
	in.Order = []string{"main"}
	in.MindMap = deliveryTestMap("unknown-section")
	result, progress, err := s.saveLoopSections(context.Background(), "map-incomplete-order", in)
	if err != nil || !progress {
		t.Fatalf("incomplete map discarded valid ordered prose: %+v %v", result, err)
	}
	_, draft, err := s.loadLoopDraft(context.Background())
	if err != nil || len(draft.Article.Sections) != 1 || draft.Article.MindMap != nil {
		t.Fatalf("unexpected saved draft after map rejection: %+v %v", draft.Article, err)
	}
	if ok, err := s.freezeLoopCandidate(context.Background(), loopFinishInput{ExpectedVersion: 1}); err != nil || ok {
		t.Fatalf("an incomplete map must still block final publication: %v %v", ok, err)
	}
}

func TestFormatRepairNeverDiscardsUniqueOrMissingSources(t *testing.T) {
	rows := json.RawMessage(`[{"cells":["x"],"sources":["t1"]}]`)
	for _, extra := range []string{`["t1","t2"]`, `["t2"]`, `[]`, `null`} {
		if sameChildCitationSet(json.RawMessage(extra), rows) {
			t.Fatalf("accepted non-redundant parent sources: %s", extra)
		}
	}
	if !sameChildCitationSet(json.RawMessage(`["t1"]`), rows) {
		t.Fatal("identical parent and row sources were not recognized")
	}
	if sameChildCitationSet(json.RawMessage(`["t1"]`), json.RawMessage(`[{"cells":["x"],"sources":[]}]`)) {
		t.Fatal("missing row sources cannot be filled from a parent")
	}
	rawTable := []byte(`{"sections":[{"key":"s","title":"t","content":[{"table":{"columns":["x"],"rows":[{"cells":["x"],"sources":["t1"]}],"ordered":true}}]}]}`)
	clean, changes, err := deliveryNormalizeRedundantFields(rawTable)
	if err != nil || len(changes) != 0 || !strings.Contains(string(clean), `"ordered":true`) {
		t.Fatal("ambiguous ordered table must remain invalid for strict decoding")
	}
	for _, raw := range []string{
		`{"activity_title":"a","activity_title":"b","sections":[]}`,
		`{"activity_title":null,"activity_title":null,"sections":[]}`,
		`{"activity_title":"a","activity_title":"a","sections":[],"sections":[]}`,
		`{"activity_title":"a","activity_title":"a","sections":[{"key":"a","key":"b"}]}`,
	} {
		if _, _, err := deliveryDeduplicateActivityTitle([]byte(raw)); err == nil {
			t.Fatalf("ambiguous business or display data was accepted: %s", raw)
		}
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
		Frames: []string{"f1"}, Caption: "“LM inference”一页把推理系统的共享功能与示例软件并列，并用一条 Requests → Route → Compute → KV cache → Tokens 的流水线示意服务过程。", VisibleFacts: []string{"流程图"},
	}}}, receipt, catalog)
	if err != nil || len(draft.Article.Sections[0].Blocks) != 1 {
		t.Fatalf("figure placement failed: %+v %v", receipt, err)
	}
	if caption := draft.Article.Sections[0].Blocks[0].Caption; strings.Contains(caption, "Compute → KV cache") || !strings.Contains(caption, "LM inference") || !strings.Contains(caption, "共享功能") {
		t.Fatalf("unsafe placement caption: %q", caption)
	}
}
