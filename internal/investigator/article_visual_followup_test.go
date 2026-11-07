package investigator

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sync/atomic"
	"testing"

	"vidlens/internal/domain"
	"vidlens/internal/media"
)

// Use real stored image assets and an isolated schema, while the model is a
// local fixture. The first model action completes prose; later actions inspect
// previously unseen pixels without receiving the original transcript again.
func seedFinalVisualOverviews(t *testing.T, s *session) {
	t.Helper()
	ctx := context.Background()
	duration := int64(600000)
	source := s.snapshot.Source
	source.DurationMS = &duration
	if _, err := s.engine.Store.Pool.Exec(ctx, "UPDATE source_snapshots SET source=$2,duration_ms=$3 WHERE id=$1", s.snapshot.ID, domain.JSON(source), duration); err != nil {
		t.Fatal(err)
	}
	var err error
	s.snapshot, err = s.engine.Store.Snapshot(ctx, s.snapshot.ID)
	if err != nil {
		t.Fatal(err)
	}
	assets, err := s.engine.Store.RunFrames(ctx, s.claim.Run.ID)
	if err != nil || len(assets) == 0 {
		t.Fatalf("fixture image missing: %v", err)
	}
	seed := assets[0]
	pixels, err := os.ReadFile(filepath.Join(s.engine.Config.DataDir, seed.StorageKey))
	if err != nil {
		t.Fatal(err)
	}
	var ids []string
	var records []deliveryVisualRecord
	for i := 0; i < 8; i++ {
		a := seed
		if i != 0 {
			a.ID, a.StorageKey = domain.ID(), domain.ID()+".jpg"
			tm := int64(i * 60000)
			a.TimeMS, a.RequestedTimeMS = &tm, &tm
			if err := os.WriteFile(filepath.Join(s.engine.Config.DataDir, a.StorageKey), pixels, 0600); err != nil {
				t.Fatal(err)
			}
			if err := s.engine.Store.AddAsset(ctx, s.claim, a); err != nil {
				t.Fatal(err)
			}
		}
		ids = append(ids, a.ID)
		records = append(records, deliveryVisualRecord{Overview: true, Goal: fmt.Sprintf("overview:%d", i), Window: media.Window{StartMS: *a.TimeMS}, Frames: []string{a.ID}, Status: "captured"})
	}
	s.cp.ArticleLoop.Frames = ids
	s.cp.ArticleLoop.Visual = deliveryVisualState{OverviewDone: true, Records: records, Timeline: &media.VisualTimeline{DurationMS: duration}}
	if err := s.engine.Store.Checkpoint(ctx, s.claim, s.cp); err != nil {
		t.Fatal(err)
	}
	s.claim.Run, err = s.engine.Store.Run(ctx, s.claim.Run.ID)
	if err != nil {
		t.Fatal(err)
	}
}

func TestFinalVisualFollowupAddsGroundedFigureWithoutTranscript(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		p := loopPayload(t, r)
		if calls.Add(1) == 1 {
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
			return
		}
		var originals []any
		_ = json.Unmarshal(p["originals"], &originals)
		if len(originals) != 0 {
			t.Error("full transcript was resent for visual selection")
		}
		var pixels []struct {
			Alias string `json:"alias"`
		}
		var brief struct {
			Sections []struct {
				ID string `json:"section_id"`
			} `json:"sections"`
		}
		var version int
		_ = json.Unmarshal(p["delivered_pixels"], &pixels)
		_ = json.Unmarshal(p["current_article"], &brief)
		_ = json.Unmarshal(p["draft_version"], &version)
		if len(pixels) < 2 || len(brief.Sections) == 0 {
			t.Errorf("missing fresh pixels or compact section targets: %s / %s", p["delivered_pixels"], p["current_article"])
			writeReviewWireArgs(w, loopFinishTool, loopFinishInput{ExpectedVersion: version})
			return
		}
		writeReviewWireArgs(w, loopSaveTool, loopSaveInput{ExpectedVersion: version, Finish: true, Sections: []loopSection{}, FigurePlacements: []deliveryFigurePlacement{{SectionID: brief.Sections[0].ID, Figure: loopFigure{Frames: []string{pixels[0].Alias}, Caption: "合成的黑色画面。", VisibleFacts: []string{"黑色画面"}}}}})
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 2 {
		t.Fatalf("optional visual action did not stop after finishing: calls=%d run=%+v err=%v", calls.Load(), run, err)
	}
	a, err := s.engine.Store.PublishedArticle(context.Background(), *run.ResultID)
	if err != nil || len(a.Sections) == 0 || len(a.Sections[0].Blocks) < 2 || a.Sections[0].Blocks[len(a.Sections[0].Blocks)-1].Type != "figure" {
		t.Fatalf("selected real fixture pixels were not published beside preserved prose: %+v %v", a, err)
	}
}

func TestFinalVisualFollowupStopsOnUnusableAction(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		_ = loopPayload(t, r)
		if calls.Add(1) == 1 {
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
			return
		}
		// The visual stage may not rewrite or replace the completed prose.
		writeReviewWireArgs(w, loopSaveTool, loopSaveInput{ExpectedVersion: 1, Title: domain.Ptr("不应覆盖的标题"), Sections: []loopSection{}})
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 2 {
		t.Fatalf("invalid optional action caused repeated calls or blocked prose: calls=%d run=%+v err=%v", calls.Load(), run, err)
	}
	a, err := s.engine.Store.PublishedArticle(context.Background(), *run.ResultID)
	if err != nil || a.Title == "不应覆盖的标题" {
		t.Fatal("visual stage overwrote the original prose", err)
	}
}

func TestFinalVisualFollowupCanRequestOneMoreCapture(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		p := loopPayload(t, r)
		n := calls.Add(1)
		if n == 1 {
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
			return
		}
		var originals []any
		_ = json.Unmarshal(p["originals"], &originals)
		if len(originals) != 0 {
			t.Error("visual follow-up resent source text")
		}
		if n == 2 {
			writeReviewWireArgs(w, "view_frames", loopViewInput{Question: "查看板书局部", StartMS: 0, EndMS: 3000, Count: 1})
			return
		}
		if n != 3 {
			t.Error("more than two optional visual actions")
		}
		var pixels []any
		_ = json.Unmarshal(p["delivered_pixels"], &pixels)
		if len(pixels) != 1 {
			t.Errorf("new targeted capture was not delivered for judgment: %s", p["delivered_pixels"])
		}
		var version int
		_ = json.Unmarshal(p["draft_version"], &version)
		writeReviewWireArgs(w, loopFinishTool, loopFinishInput{ExpectedVersion: version})
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	visualVideo(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 3 {
		t.Fatalf("targeted follow-up did not finish in two optional actions: calls=%d run=%+v err=%v", calls.Load(), run, err)
	}
}

func TestFinalVisualFollowupKeepsProseWhenCaptureFails(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		_ = loopPayload(t, r)
		if calls.Add(1) == 1 {
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
			return
		}
		// A request outside the source cannot produce fresh pixels.
		writeReviewWireArgs(w, "view_frames", loopViewInput{Question: "查看课件", StartMS: 599000, EndMS: 610000, Count: 1})
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 2 {
		t.Fatalf("failed optional screenshot blocked the saved article: calls=%d run=%+v err=%v", calls.Load(), run, err)
	}
}

func TestFinalVisualFollowupKeepsProseOnModelError(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		_ = loopPayload(t, r)
		if calls.Add(1) == 1 {
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
			return
		}
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"error":{"message":"fixture failure"}}`))
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() < 2 {
		t.Fatalf("optional model error blocked the saved article: calls=%d run=%+v err=%v", calls.Load(), run, err)
	}
}

func TestFinalVisualFollowupIgnoresUnadvertisedStop(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		_ = loopPayload(t, r)
		if calls.Add(1) == 1 {
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
			return
		}
		writeReviewWireArgs(w, "stop_article", loopCannotCompleteInput{Reason: "无法判断画面", EvidenceIDs: []string{}})
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 2 {
		t.Fatalf("unadvertised stop blocked an already complete article: calls=%d run=%+v err=%v", calls.Load(), run, err)
	}
}

func TestFinalVisualFollowupRespectsRemainingTime(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	s.cp.ArticleLoop.Budget.ActiveSeconds = 1
	started, err := s.scheduleFinalVisualPass(context.Background())
	if err != nil || started || s.cp.ArticleLoop.Visual.FinalPassStarted {
		t.Fatalf("optional visual pass consumed an unavailable time budget: started=%v err=%v", started, err)
	}
}

func TestFinalVisualFollowupStopsAtCallBudget(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	l := s.cp.ArticleLoop
	l.Visual.FinalPassStarted = true
	s.cp.Calls = l.Budget.Calls
	l.Visual.FinalPassStartSlot = s.cp.Calls - 1
	l.NextFrames = []string{l.Frames[0]}
	keepGoing, reason, err := s.continueFinalVisualPass(context.Background())
	if err != nil || keepGoing || reason != "call_budget" {
		t.Fatalf("optional work should stop at the frozen call budget: continue=%v reason=%q err=%v", keepGoing, reason, err)
	}
}
