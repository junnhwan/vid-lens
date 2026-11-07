package investigator

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"slices"
	"sync/atomic"
	"testing"

	"github.com/cloudwego/eino/schema"
	"vidlens/internal/domain"
)

func recoverySession(revision string) *session {
	frames := make([]string, 20)
	for i := range frames {
		frames[i] = fmt.Sprintf("asset-%d", i+1)
	}
	return &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: revision, Frames: frames}}}
}

func TestFailedAuthorResponseRetainsOnlyReferencedDeliveredPixelsOnce(t *testing.T) {
	s := recoverySession(domain.CurrentArticleDelivery)
	l := s.cp.ArticleLoop
	p := articleLoopCall{Mode: "author", Frames: []string{l.Frames[0], l.Frames[1]}}
	msg := &schema.Message{ToolCalls: []schema.ToolCall{{Function: schema.FunctionCall{Name: loopSaveTool, Arguments: `{"figure_placements":[{"frames":["f2","f8","f1"]}],"bad":{`}}}}
	if _, err := s.applyLoopResponse(context.Background(), p, msg); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(l.NextFrames, []string{l.Frames[1], l.Frames[0]}) {
		t.Fatalf("lost referenced delivered pixels or included an unseen pixel: %v", l.NextFrames)
	}
	l.NextFrames = nil
	if _, err := s.applyLoopResponse(context.Background(), p, msg); err != nil {
		t.Fatal(err)
	}
	if len(l.NextFrames) != 0 {
		t.Fatalf("same failed response caused repeated visual input: %v", l.NextFrames)
	}

	old := recoverySession(domain.ArticleDeliveryV16)
	if _, err := old.applyLoopResponse(context.Background(), p, msg); err != nil || len(old.cp.ArticleLoop.NextFrames) != 0 {
		t.Fatalf("V16 recovery behavior changed: %+v %v", old.cp.ArticleLoop.NextFrames, err)
	}
}

func TestCourseV16MalformedResponseKeepsActualFigureCandidates(t *testing.T) {
	path := os.Getenv("VIDLENS_V16_BAD_RESPONSE")
	if path == "" {
		t.Skip("real malformed response not provided")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	s := recoverySession(domain.CurrentArticleDelivery)
	l := s.cp.ArticleLoop
	p := articleLoopCall{Mode: "author", Frames: append([]string{}, l.Frames[12:17]...)}
	msg := &schema.Message{ToolCalls: []schema.ToolCall{{Function: schema.FunctionCall{Name: loopSaveTool, Arguments: string(raw)}}}}
	if _, err := s.applyLoopResponse(context.Background(), p, msg); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(l.NextFrames, []string{l.Frames[13], l.Frames[15]}) {
		t.Fatalf("real failed response did not preserve f14 and f16: %v", l.NextFrames)
	}
}

func TestFailedAuthorRecoveryRedeliversPixelsInNextCall(t *testing.T) {
	var calls atomic.Int32
	s := loopFixture(t, func(w http.ResponseWriter, r *http.Request) {
		p := loopPayload(t, r)
		var pixels []struct {
			Alias string `json:"alias"`
		}
		if err := json.Unmarshal(p["delivered_pixels"], &pixels); err != nil {
			t.Error(err)
		}
		switch calls.Add(1) {
		case 1:
			if len(pixels) != 1 || pixels[0].Alias != "f1" {
				t.Errorf("first call did not receive the fixture pixel: %+v", pixels)
			}
			args := `{"figure_placements":[{"figure":{"frames":["f1"]}}],"broken":{`
			chunk := map[string]any{"choices": []any{map[string]any{"index": 0, "delta": map[string]any{"role": "assistant", "tool_calls": []any{map[string]any{"index": 0, "id": "failed-save", "type": "function", "function": map[string]any{"name": loopSaveTool, "arguments": args}}}}, "finish_reason": "tool_calls"}}}
			w.Header().Set("Content-Type", "text/event-stream")
			fmt.Fprintf(w, "data: %s\n\ndata: [DONE]\n\n", domain.JSON(chunk))
		case 2:
			if len(pixels) != 1 || pixels[0].Alias != "f1" {
				t.Errorf("recovery call did not receive the referenced pixel: %+v", pixels)
			}
			writeReviewWireArgs(w, loopSaveTool, conceptMapWrite())
		default:
			t.Error("visual recovery introduced an extra model call")
		}
	}, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	l := s.cp.ArticleLoop
	l.Frames = l.Frames[:1]
	l.Visual.Records = l.Visual.Records[:1]
	if err := s.engine.Store.Checkpoint(context.Background(), s.claim, s.cp); err != nil {
		t.Fatal(err)
	}
	var err error
	s.claim.Run, err = s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.engine.Run(context.Background(), s.claim, s.profile); err != nil {
		t.Fatal(err)
	}
	run, err := s.engine.Store.Run(context.Background(), s.claim.Run.ID)
	if err != nil || run.ResultID == nil || calls.Load() != 2 {
		t.Fatalf("recovery failed to publish in the expected two calls: calls=%d status=%s result=%v err=%v", calls.Load(), run.Status, run.ResultID != nil, err)
	}
	a, err := s.engine.Store.PublishedArticle(context.Background(), *run.ResultID)
	if err != nil || len(a.Sections) == 0 || len(a.Sections[0].Blocks) < 2 || a.Sections[0].Blocks[1].Type != "figure" {
		t.Fatalf("recovered picture was not published: %+v %v", a, err)
	}
}

func TestExplicitEarlierOverviewReloadIncludesLaterCandidate(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	seedFinalVisualOverviews(t, s)
	l := s.cp.ArticleLoop
	l.Visual.Records[0].Goal = "overview:0"
	l.Visual.Records[1].Goal = "overview-followup:0"
	l.NextFrames = []string{l.Frames[0]}
	l.SeenFrames = []string{l.Frames[1]}
	p := articleLoopCall{Frames: []string{l.Frames[0]}}
	if err := s.deliveryVisualFramesForCall(context.Background(), &p); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(p.Frames, []string{l.Frames[0], l.Frames[1]}) {
		t.Fatalf("earlier reload did not include its later overview candidate: %v", p.Frames)
	}
	// The additional candidate is for an explicit revisit only, not every first view.
	l.NextFrames = nil
	p.Frames = []string{l.Frames[0]}
	if err := s.deliveryVisualFramesForCall(context.Background(), &p); err != nil || len(p.Frames) != 1 {
		t.Fatalf("unsolicited paired input: %v %v", p.Frames, err)
	}
	l.NextFrames = []string{l.Frames[0]}
	l.ReviewRevision = domain.ArticleDeliveryV16
	p.Frames = []string{l.Frames[0]}
	if err := s.deliveryVisualFramesForCall(context.Background(), &p); err != nil || len(p.Frames) != 1 {
		t.Fatalf("V16 paired input changed: %v %v", p.Frames, err)
	}
}
