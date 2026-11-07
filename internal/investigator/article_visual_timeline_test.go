package investigator

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"vidlens/internal/domain"
	"vidlens/internal/media"
)

func timelineSession(cues []media.VisualCue) *session {
	return &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: domain.ArticleDeliveryV8, Visual: deliveryVisualState{Timeline: &media.VisualTimeline{DurationMS: 120000, SceneStatus: "partial", OCRStatus: "partial", Cues: cues}}}}}
}

func TestVisualTimelineChoosesCuesWithinEachWindowBin(t *testing.T) {
	s := timelineSession([]media.VisualCue{
		{TimeMS: 6000, Reason: "scene", OCR: "ERROR 42"},
		{TimeMS: 31000, Reason: "scene", OCR: "配置"},
		{TimeMS: 50000, Reason: "periodic"},
	})
	w := media.Window{StartMS: 0, EndMS: 60000, Count: 3}
	if got := s.deliveryTimelineTimes(w, "查看 ERROR 42"); !slices.Equal(got, []int64{6000, 31000, 50000}) {
		t.Fatalf("wrong candidate times: %v", got)
	}
	if got := s.deliveryTimelineTimes(media.Window{StartMS: 0, EndMS: 2, Count: 3}, ""); got != nil {
		t.Fatalf("invalid tiny window must retain existing behavior: %v", got)
	}
}

func TestVisualTimelineNarrowWindowUsesMatchingOCR(t *testing.T) {
	cues := []media.VisualCue{{TimeMS: 13000, OCR: "ERROR 42"}, {TimeMS: 130000, OCR: "SERVICE READY"}}
	if got := deliveryTimelineNarrowCenter(cues, "查看 ERROR 42", 0, 180000, 90000); got != 30000 {
		t.Fatalf("matching early cue lost after narrowing: %d", got)
	}
	if got := deliveryTimelineNarrowCenter(cues, "unknown", 0, 180000, 90000); got != 90000 {
		t.Fatalf("no match should preserve centered fallback: %d", got)
	}
}

func TestVisualTimelinePrefersStrongerChangeWithinBin(t *testing.T) {
	cues := []media.VisualCue{{TimeMS: 45000, Reason: "subtle_change", ChangeScore: 0.11}, {TimeMS: 58000, Reason: "subtle_change", ChangeScore: 0.44}}
	got := deliveryTimelineTimesForCues(cues, media.Window{StartMS: 40000, EndMS: 60000, Count: 1}, "")
	if !slices.Equal(got, []int64{58000}) {
		t.Fatalf("stronger change not retained: %v", got)
	}
}

func TestVisualTimelineAvoidsDuplicateBoundaryFrames(t *testing.T) {
	cues := []media.VisualCue{
		{TimeMS: 39000, Reason: "scene", ChangeScore: 3},
		{TimeMS: 41000, Reason: "scene", ChangeScore: 3},
		{TimeMS: 49000, Reason: "subtle_change", ChangeScore: 0.5},
	}
	got := deliveryTimelineTimesForCues(cues, media.Window{StartMS: 0, EndMS: 60000, Count: 3}, "")
	if !slices.Equal(got, []int64{10000, 39000, 49000}) {
		t.Fatalf("two nearly identical boundary frames consumed the candidates: %v", got)
	}
}

func TestVisualTimelineMatchesOCRAndKeepsLaterChange(t *testing.T) {
	cues := []media.VisualCue{
		{TimeMS: 5000, Reason: "scene", ChangeScore: 4},
		{TimeMS: 35000, Reason: "subtle_change", ChangeScore: 0.5, OCR: "nuclear option"},
		{TimeMS: 46000, Reason: "subtle_change", ChangeScore: 1.3},
	}
	w := media.Window{StartMS: 0, EndMS: 60000, Count: 2}
	got := deliveryTimelineTimesForCues(cues, w, "确认 nuclear option 的画面")
	if !slices.Equal(got, []int64{35000, 46000}) {
		t.Fatalf("matched frame and later change not paired: %v", got)
	}
	got = deliveryTimelineTimesForCues(cues, w, "查看 agent")
	if !slices.Equal(got, []int64{5000, 46000}) {
		t.Fatalf("weak OCR match should keep window distribution: %v", got)
	}
}

func TestVisualTimelineKeepsOldCaptureBudgetsFrozen(t *testing.T) {
	if w, f := deliveryVisualLimits(domain.ArticleDeliveryV7); w != 6 || f != 18 {
		t.Fatalf("old budget changed: %d %d", w, f)
	}
	if w, f := deliveryVisualLimits(domain.ArticleDeliveryV8); w != 8 || f != 24 {
		t.Fatalf("unexpected new budget: %d %d", w, f)
	}
}

func TestVisualTimelineNavigationKeepsASRAndOCRBoundaries(t *testing.T) {
	s := timelineSession([]media.VisualCue{{TimeMS: 8000, OCR: "ERROR 42", OCRStatus: "complete"}, {TimeMS: 110000, OCR: "later"}})
	s.transcript = []domain.Segment{{StartMS: 0, EndMS: 60000, Text: "rough ASR"}}
	payload := s.deliveryTimelineNavigation([]string{"t1"}, 0)
	cues := payload["cues"].([]media.VisualCue)
	if len(cues) != 1 || cues[0].OCR != "ERROR 42" || payload["scene_status"] != "partial" || payload["range_end_ms"] != int64(90000) {
		t.Fatalf("wrong advisory navigation: %+v", payload)
	}
	if visualTextOverlap("查看 Error 42", cues[0].OCR) == 0 {
		t.Fatal("OCR search should match")
	}
	old := s.cp.ArticleLoop.ReviewRevision
	s.cp.ArticleLoop.ReviewRevision = domain.ArticleDeliveryV7
	if s.deliveryTimeline() || !s.deliveryConceptMaps() {
		t.Fatal("older V7 must keep its frozen behavior and concept map")
	}
	s.cp.ArticleLoop.ReviewRevision = old
}

func TestVisualTimelineNavigationLimitCoversRange(t *testing.T) {
	cues := make([]media.VisualCue, 200)
	for i := range cues {
		cues[i].TimeMS = int64(i)
	}
	got := limitVisualNavigation(cues, 48, 0)
	if len(got) != 48 || got[0].TimeMS > 10 || got[len(got)-1].TimeMS < 190 {
		t.Fatalf("limited navigation concentrated at one end: %+v", got)
	}
}

func TestVisualTimelineNavigationRotatesOCRHints(t *testing.T) {
	cues := make([]media.VisualCue, 120)
	for i := range cues {
		cues[i] = media.VisualCue{TimeMS: int64(i), OCR: "text"}
	}
	seen := map[int64]bool{}
	for slot := 0; slot < 4; slot++ {
		page := limitVisualNavigation(cues, 48, slot)
		if len(page) > 48 {
			t.Fatalf("navigation exceeded its budget: %d", len(page))
		}
		for _, cue := range page {
			seen[cue.TimeMS] = true
		}
	}
	if len(seen) != len(cues) {
		t.Fatalf("OCR hints never delivered across calls: %d/%d", len(seen), len(cues))
	}
}

func TestDeliveryV8TimelinePersistsAndSelectsRealFrames(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.ArticleDeliveryV8)
	ctx := context.Background()
	s.snapshot.DurationMS = 6000
	if _, err := s.engine.Store.Pool.Exec(ctx, "UPDATE source_snapshots SET duration_ms=6000 WHERE id=$1", s.snapshot.ID); err != nil {
		t.Fatal(err)
	}
	visualVideo(t, s)
	if err := s.prepareDeliveryTimeline(ctx); err != nil {
		t.Fatal(err)
	}
	first := s.cp.ArticleLoop.Visual.Timeline
	if first == nil || first.CandidateCount == 0 {
		t.Fatalf("timeline not prepared: %+v", first)
	}
	next := reloadLoopSession(t, s)
	if next.cp.ArticleLoop.Visual.Timeline == nil || next.cp.ArticleLoop.Visual.Timeline.CandidateCount != first.CandidateCount {
		t.Fatal("timeline not checkpointed")
	}
	replayed, err := next.engine.Media.VisualTimeline(ctx, next.claim)
	if err != nil || replayed.CandidateCount != first.CandidateCount {
		t.Fatalf("timeline operation did not replay: %+v %v", replayed, err)
	}
	r, err := next.captureDeliveryVisual(ctx, "timeline-selection", deliveryVisualRequest{Key: "board", Question: "查看画面", StartMS: 0, EndMS: 6000, Count: 1}, false)
	if err != nil || len(r.Frames) != 1 || len(r.Window.TimesMS) != 1 || r.WindowScan != "complete" || r.WindowScanMS < 1 {
		t.Fatalf("timeline candidate not delivered: %+v %v", r, err)
	}
	a, err := next.engine.Store.Asset(ctx, r.Frames[0])
	if err != nil || a.TimeMS == nil || *a.TimeMS < 0 || *a.TimeMS >= 6000 {
		t.Fatalf("actual source time missing: %+v %v", a, err)
	}
}
