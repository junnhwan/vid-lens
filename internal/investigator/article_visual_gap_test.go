package investigator

import (
	"context"
	"encoding/json"
	"net/http"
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
	for _, caption := range []string{"右栏尚未列出条目", "列表未展开", "第六项尚未出现"} {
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
