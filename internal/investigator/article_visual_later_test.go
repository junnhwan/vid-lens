package investigator

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/cloudwego/eino/schema"
	"vidlens/internal/domain"
	"vidlens/internal/media"
)

// The V15 course requested a complete six-item slide over a wide range. The
// first candidate was 34:38, but the old follow-up was only 15 seconds later,
// before the final item appeared even though the search window extended further.
func TestListFollowupReachesLaterStateWithinBoundedWindow(t *testing.T) {
	original := media.Window{StartMS: 2032500, EndMS: 2092500, Count: 2}
	expanded := media.Window{StartMS: 2062500, EndMS: 2122500, Count: 2}
	cues := []media.VisualCue{{TimeMS: 2078250, Reason: "subtle_change", ChangeScore: 0.24}}
	old := deliveryListComparisonTimes(cues, original, expanded, "完整六项能力条目")
	if len(old) != 2 || old[1] != 2093250 {
		t.Fatalf("V15 selection changed: %v", old)
	}
	times := deliveryListComparisonTimesLater(cues, original, expanded, "完整六项能力条目")
	if len(times) != 2 || times[0] != 2078250 || times[1] < 2107000 || times[1] >= expanded.EndMS {
		t.Fatalf("did not inspect a later candidate within the allowed window: %v", times)
	}
	cues = append(cues, media.VisualCue{TimeMS: 2104000, Reason: "scene"})
	times = deliveryListComparisonTimesLater(cues, original, expanded, "完整六项能力条目")
	if len(times) != 2 || times[1] >= 2104000 {
		t.Fatalf("follow-up crossed a detected scene boundary: %v", times)
	}
}

func TestCourseV15CapabilityReplay(t *testing.T) {
	globalPath, localPath := os.Getenv("VIDLENS_VISUAL_GLOBAL"), os.Getenv("VIDLENS_VISUAL_LOCAL")
	if globalPath == "" || localPath == "" {
		t.Skip("real course cues not provided")
	}
	var global struct {
		Timeline media.VisualTimeline `json:"timeline"`
	}
	var local struct {
		Cues []media.VisualCue `json:"cues"`
	}
	for _, source := range []struct {
		path   string
		target any
	}{{globalPath, &global}, {localPath, &local}} {
		data, err := os.ReadFile(source.path)
		if err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(data, source.target); err != nil {
			t.Fatal(err)
		}
	}
	original := media.Window{StartMS: 2032500, EndMS: 2092500, Count: 2}
	expanded := media.Window{StartMS: 2062500, EndMS: 2122500, Count: 2}
	question := "希望看清课件上列出的六项智能体能力条目（准确工具调用、长上下文一致性、可定制性、复杂任务管理、环境理解、安全）的完整文字与排版。"
	times := deliveryListComparisonTimesLater(append(global.Timeline.Cues, local.Cues...), original, expanded, question)
	if len(times) != 2 || times[0] != 2078250 || times[1] < 2107000 || times[1] >= expanded.EndMS {
		t.Fatalf("real V15 request missed later candidate: %v", times)
	}
	t.Logf("real request candidates: %v", times)
}

func TestConflictingDisplayTitlesDoNotDiscardArticleData(t *testing.T) {
	raw := []byte(`{"activity_title":"整理章节","activity_title":"写入章节","expected_version":0,"sections":[]}`)
	if _, _, err := deliveryDeduplicateActivityTitle(raw); err == nil {
		t.Fatal("V15 must continue rejecting different duplicate titles")
	}
	repaired, changed, err := deliveryDropAmbiguousActivityTitle(raw)
	if err != nil || !changed || strings.Contains(string(repaired), "activity_title") || !strings.Contains(string(repaired), `"expected_version":0`) {
		t.Fatalf("ambiguous display-only metadata discarded the action: %s changed=%v err=%v", repaired, changed, err)
	}
	for _, bad := range []string{
		`{"activity_title":"a","activity_title":"b","expected_version":0,"expected_version":1}`,
		`{"activity_title":"a","activity_title":"b","sections":[{"title":"a","title":"b"}]}`,
		`{"activity_title":"a","activity_title":42,"sections":[]}`,
	} {
		if _, _, err := deliveryDropAmbiguousActivityTitle([]byte(bad)); err == nil {
			t.Fatalf("accepted ambiguous business data or invalid metadata: %s", bad)
		}
	}
}

func TestConflictingDisplayTitlesAreSavedOnlyForNewPolicy(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	s.cp.ArticleLoop.ReadSources = s.loopAllSourceAliases()
	raw := `{"activity_title":"整理章节","activity_title":"写入章节","expected_version":0,"sections":[{"key":"one","title":"正文","content":[{"text":"来源事实。","sources":["t1"]}]}]}`
	msg := &schema.Message{ToolCalls: []schema.ToolCall{{Function: schema.FunctionCall{Name: loopSaveTool, Arguments: raw}}}}
	progress, err := s.applyLoopResponse(context.Background(), articleLoopCall{Mode: "author", Slot: 0}, msg)
	if err != nil || !progress {
		t.Fatalf("valid action was discarded: progress=%v err=%v feedback=%s", progress, err, s.cp.ArticleLoop.Feedback)
	}
	_, draft, err := s.loadLoopDraft(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(draft.Article.Sections) != 1 {
		t.Fatalf("cited section not preserved: %+v", draft.Article.Sections)
	}

	old := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.ArticleDeliveryV15)
	old.cp.ArticleLoop.ReadSources = old.loopAllSourceAliases()
	progress, err = old.applyLoopResponse(context.Background(), articleLoopCall{Mode: "author", Slot: 0}, msg)
	if err != nil || progress || !strings.Contains(string(old.cp.ArticleLoop.Feedback), "duplicate JSON key") {
		t.Fatalf("V15 behavior changed: progress=%v err=%v feedback=%s", progress, err, old.cp.ArticleLoop.Feedback)
	}
}

func TestCourseV15ConflictingDisplayTitleReplay(t *testing.T) {
	path := os.Getenv("VIDLENS_MODEL_RESPONSE")
	if path == "" {
		t.Skip("real model response not provided")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	clean, changed, err := deliveryDropAmbiguousActivityTitle(raw)
	if err != nil || !changed {
		t.Fatalf("could not remove the ambiguous display field: changed=%v err=%v", changed, err)
	}
	clean, repairs, err := deliveryNormalizeRedundantFields(clean)
	if err != nil {
		t.Fatal(err)
	}
	var in loopSaveInput
	if err := decodeDeliveryConceptMapWrite(clean, &in); err != nil {
		t.Fatalf("real response still cannot decode: %v", err)
	}
	if len(in.Sections) == 0 {
		t.Fatal("real response contained no sections")
	}
	t.Logf("real response decoded: sections=%d additional_redundant_repairs=%d", len(in.Sections), len(repairs))
}
