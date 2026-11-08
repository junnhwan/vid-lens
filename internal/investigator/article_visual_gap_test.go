package investigator

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"sync/atomic"
	"testing"

	"vidlens/internal/domain"
	"vidlens/internal/media"
)

func TestIncompleteFigureGetsBoundedPostDraftComparison(t *testing.T) {
	for _, decision := range []string{"replace", "skip", "reject_old"} {
		t.Run(decision, func(t *testing.T) {
			var calls atomic.Int32
			s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
				p := loopPayload(t, r)
				if calls.Add(1) == 1 {
					in := conceptMapWrite()
					in.Sections[0].Content[1].Figure.Caption = "课件尚未列出条目，只显示标题。"
					writeReviewWireArgs(w, loopSaveTool, in)
					return
				}
				var followup struct {
					Target struct {
						SectionID  string   `json:"section_id"`
						BlockID    string   `json:"block_id"`
						Candidates []string `json:"candidate_aliases"`
					} `json:"target"`
				}
				var originals, pixels []any
				var version int
				var budget struct {
					Instruction string `json:"instruction"`
				}
				_ = json.Unmarshal(p["visual_followup"], &followup)
				_ = json.Unmarshal(p["originals"], &originals)
				_ = json.Unmarshal(p["delivered_pixels"], &pixels)
				_ = json.Unmarshal(p["draft_version"], &version)
				_ = json.Unmarshal(p["completion_budget"], &budget)
				if !strings.Contains(budget.Instruction, "Compare the delivered original figure") {
					t.Error("comparison input does not ask to compare old and new pixels")
				}
				if len(originals) != 0 || len(pixels) < 2 || followup.Target.SectionID == "" || followup.Target.BlockID == "" || len(followup.Target.Candidates) == 0 {
					t.Errorf("missing bounded comparison or resent transcript: target=%+v pixels=%d originals=%d", followup.Target, len(pixels), len(originals))
					writeReviewWireArgs(w, loopFinishTool, loopFinishInput{ExpectedVersion: version})
					return
				}
				if decision == "skip" {
					writeReviewWireArgs(w, loopFinishTool, loopFinishInput{ExpectedVersion: version})
					return
				}
				frame := followup.Target.Candidates[0]
				if decision == "reject_old" {
					frame = "f1"
				}
				writeReviewWireArgs(w, loopSaveTool, loopSaveInput{ExpectedVersion: version, Finish: true, Sections: []loopSection{}, FigurePlacements: []deliveryFigurePlacement{{
					SectionID: followup.Target.SectionID, AfterBlockID: followup.Target.BlockID,
					Figure: loopFigure{Frames: []string{frame}, Caption: "合成画面的较晚状态。", VisibleFacts: []string{"合成画面"}},
				}}})
			}, domain.CurrentArticleDelivery)
			seedFinalVisualOverviews(t, s)
			ctx := context.Background()
			duration := int64(6000)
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
			visualVideo(t, s)
			l := s.cp.ArticleLoop
			l.Frames = l.Frames[:1]
			l.Visual.Records = l.Visual.Records[:1]
			l.Visual.Timeline = &media.VisualTimeline{DurationMS: duration}
			if err := s.engine.Store.Checkpoint(ctx, s.claim, s.cp); err != nil {
				t.Fatal(err)
			}
			s.claim.Run, err = s.engine.Store.Run(ctx, s.claim.Run.ID)
			if err != nil {
				t.Fatal(err)
			}
			if err := s.engine.Run(ctx, s.claim, s.profile); err != nil {
				t.Fatal(err)
			}
			run, err := s.engine.Store.Run(ctx, s.claim.Run.ID)
			if err != nil || run.ResultID == nil || calls.Load() != 2 {
				t.Fatalf("post-draft comparison not completed: calls=%d status=%s err=%v", calls.Load(), run.Status, err)
			}
			a, err := s.engine.Store.PublishedArticle(ctx, *run.ResultID)
			if err != nil {
				t.Fatal(err)
			}
			var captions []string
			for _, section := range a.Sections {
				for _, block := range section.Blocks {
					if block.Type == "figure" {
						captions = append(captions, block.Caption)
					}
				}
			}
			if len(captions) != 1 {
				t.Fatalf("expected one figure, got %v", captions)
			}
			if decision == "replace" && captions[0] != "合成画面的较晚状态。" {
				t.Fatalf("new candidate was not selected: %v", captions)
			}
			if decision != "replace" && captions[0] != "课件尚未列出条目，只显示标题。" {
				t.Fatalf("old figure was not preserved: %v", captions)
			}
		})
	}
}

func TestIncompleteFigureTriggerKeepsOldPolicyFrozen(t *testing.T) {
	for _, caption := range []string{"右栏尚未列出条目", "列表未展开", "第六项尚未出现", "左右两栏标题尚未填入内容"} {
		if !deliveryCaptionReportsIncomplete(caption) {
			t.Fatalf("missed explicit visual gap: %s", caption)
		}
	}
	if deliveryCaptionReportsIncomplete("左右两栏均显示完整条目") {
		t.Fatal("complete caption triggered optional capture")
	}
	for _, policy := range []string{domain.ArticleDeliveryV17, domain.ArticleDeliveryV18} {
		s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: policy}}}
		if s.deliveryFinalGapRepair() {
			t.Fatalf("older policy started new replacement path: %s", policy)
		}
	}
}

func TestFinalGapKeepsOriginalAndOneCandidateWithinImageBudget(t *testing.T) {
	state := &articleLoopState{ReviewRevision: domain.CurrentArticleDelivery, Visual: deliveryVisualState{
		FinalGap: &deliveryFinalGap{OldFrame: "original", CandidateFrames: []string{"first", "later"}},
		Records:  []deliveryVisualRecord{{Frames: []string{"first", "later"}, LookaheadMS: 1000}},
	}}
	s := &session{cp: checkpoint{ArticleLoop: state}}
	frames := []string{"original", "first", "later"}
	if got := s.limitFinalVisualFrames(frames, 2); !slices.Equal(got, []string{"original", "first"}) {
		t.Fatalf("two remaining image slots must permit an original/candidate comparison: %v", got)
	}
	state.Visual.FinalGap = nil
	if got := s.limitFinalVisualFrames(frames, 2); !slices.Equal(got, []string{"original"}) {
		t.Fatalf("an ordinary overview pair must still stay together: %v", got)
	}
}

func TestFinalGapRejectsCandidateNotDeliveredInComparison(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	ctx := context.Background()
	l := s.cp.ArticleLoop
	old, previouslySeen, delivered := l.Frames[0], l.Frames[1], l.Frames[2]
	l.SeenFrames = []string{old, previouslySeen, delivered}
	l.Pending = &articleLoopCall{Mode: "author", Frames: []string{old, delivered}}
	l.Visual.FinalPassStarted = true
	l.Visual.FinalGap = &deliveryFinalGap{SectionID: "s1", BlockID: "figure", OldFrame: old, CandidateFrames: []string{previouslySeen, delivered}}
	catalog, err := s.loopCatalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	draft := articleLoopDraft{Article: domain.Article{Sections: []domain.Section{{ID: "s1", Title: "画面", Blocks: []domain.Block{{ID: "figure", Type: "figure", FrameIDs: []string{old}}}}}, Citations: map[string]domain.Citation{}}, Notes: map[string]loopFrameNote{}}
	placement := deliveryFigurePlacement{SectionID: "s1", AfterBlockID: "figure", Figure: loopFigure{Frames: []string{"f2"}, Caption: "较晚画面", VisibleFacts: []string{"画面"}}}
	receipt := &loopReceipt{Created: map[string]string{}}
	if err := s.placeDeliveryFigures(ctx, &draft, []deliveryFigurePlacement{placement}, receipt, catalog); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(draft.Article.Sections[0].Blocks[0].FrameIDs, []string{old}) || len(receipt.FigureOmissions) == 0 {
		t.Fatal("a candidate from a previous call replaced the figure without a current comparison")
	}
	placement.Figure.Frames = []string{"f3"}
	if err := s.placeDeliveryFigures(ctx, &draft, []deliveryFigurePlacement{placement}, receipt, catalog); err != nil || !slices.Equal(draft.Article.Sections[0].Blocks[0].FrameIDs, []string{delivered}) {
		t.Fatalf("a candidate delivered in this comparison should remain eligible: %v", err)
	}
}

func TestPostDraftCaptureReservesOnlyTheComparisonCall(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	s.cp.Calls = s.cp.ArticleLoop.Budget.Calls - 1
	before, err := s.deliveryVisualAllowance(context.Background(), domain.Article{}, false)
	if err != nil || before.Allowed || before.Reason != "prose_calls_reserved" {
		t.Fatalf("unfinished prose lost its reserve: %+v %v", before, err)
	}
	after, err := s.deliveryVisualAllowance(context.Background(), domain.Article{}, true)
	if err != nil || !after.Allowed || after.ProseMSReserved != deliveryFinalVisualTimeout.Milliseconds() {
		t.Fatalf("completed prose prevented the remaining comparison: %+v %v", after, err)
	}
}

func TestFinalVisualDoesNotInvalidateCompleteDraft(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		p := loopPayload(t, r)
		if calls.Add(1) == 1 {
			in := conceptMapWrite()
			for i := len(in.Sections[0].Content); i < 400; i++ {
				value := fmt.Sprintf("用于边界验证的正文块 %d。", i)
				in.Sections[0].Content = append(in.Sections[0].Content, loopContent{Text: &value, Sources: []string{"t1"}})
			}
			writeReviewWireArgs(w, loopSaveTool, in)
			return
		}
		var brief struct {
			Sections []struct {
				ID string `json:"section_id"`
			} `json:"sections"`
		}
		var pixels []struct {
			Alias string `json:"alias"`
		}
		var version int
		_ = json.Unmarshal(p["current_article"], &brief)
		_ = json.Unmarshal(p["delivered_pixels"], &pixels)
		_ = json.Unmarshal(p["draft_version"], &version)
		if len(brief.Sections) == 0 || len(pixels) == 0 {
			t.Error("missing final visual input")
			return
		}
		writeReviewWireArgs(w, loopSaveTool, loopSaveInput{ExpectedVersion: version, Finish: true, Sections: []loopSection{}, FigurePlacements: []deliveryFigurePlacement{{SectionID: brief.Sections[0].ID, Figure: loopFigure{Frames: []string{pixels[0].Alias}, Caption: "可选图片", VisibleFacts: []string{"画面"}}}}})
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 2 {
		t.Fatalf("complete draft was not published after optional insertion: %+v calls=%d err=%v", run, calls.Load(), err)
	}
	a, err := s.engine.Store.PublishedArticle(context.Background(), *run.ResultID)
	if err != nil || len(a.Sections) != 1 || len(a.Sections[0].Blocks) != 400 {
		t.Fatalf("original 400-block article was not preserved: err=%v", err)
	}
}
