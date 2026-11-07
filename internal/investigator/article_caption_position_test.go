package investigator

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"vidlens/internal/domain"
)

const courseV17PositionCaption = "“What you should be able to do”幻灯片：左侧列出五条编号目标，下方一排图标依次标着 Build、Evaluate、Train、Safety、Research。"

func TestCaptionDoesNotAssertWholeNumberedListIsOnOneSide(t *testing.T) {
	s := &session{cp: checkpoint{ArticleLoop: &articleLoopState{ReviewRevision: domain.CurrentArticleDelivery}}}
	catalog := map[string]domain.Citation{"f1": {ID: "f1", Kind: "video_frame", FrameID: "actual-frame"}}
	in := loopSection{Title: "课程目标", Content: []loopContent{{Figure: &loopFigure{
		Frames: []string{"f1"}, Caption: courseV17PositionCaption,
		VisibleFacts: []string{"左侧列出五条编号目标", "下方有五个图标"},
	}}}}
	got := s.deliverySection(in, catalog)
	f := got.Content[0].Figure
	if strings.Contains(f.Caption, "左侧列出五条") || !strings.Contains(f.Caption, "图中可见目标") || !strings.Contains(f.Caption, "Build、Evaluate、Train、Safety、Research") {
		t.Fatalf("unsafe position retained or independent information lost: %s", f.Caption)
	}
	if strings.Contains(f.VisibleFacts[0], "左侧列出五条") || f.VisibleFacts[1] != "下方有五个图标" {
		t.Fatalf("visible facts not conservatively handled: %+v", f.VisibleFacts)
	}
	control := "左侧是工具调用，右侧是工具结果。"
	in.Content[0].Figure.Caption = control
	if actual := s.deliverySection(in, catalog).Content[0].Figure.Caption; actual != control {
		t.Fatalf("unrelated spatial description changed: %s", actual)
	}
	separate := deliveryConservativeListPositionFigure(loopFigure{Caption: "右侧显示 3 个步骤；左侧只显示两项目标。"})
	if separate.Caption != "图中可见步骤；左侧只显示两项目标。" {
		t.Fatalf("unexpected list-position rewrite: %s", separate.Caption)
	}
	s.cp.ArticleLoop.ReviewRevision = domain.ArticleDeliveryV17
	in.Content[0].Figure.Caption = courseV17PositionCaption
	if actual := s.deliverySection(in, catalog).Content[0].Figure.Caption; actual != courseV17PositionCaption {
		t.Fatalf("V17 caption behavior changed: %s", actual)
	}
}

func TestPlacedCaptionAlsoDropsUnverifiedListPosition(t *testing.T) {
	s := loopFixture(t, func(http.ResponseWriter, *http.Request) { t.Error("no model call expected") }, domain.CurrentArticleDelivery)
	assets, err := s.engine.Store.RunFrames(context.Background(), s.claim.Run.ID)
	if err != nil || len(assets) == 0 {
		t.Fatalf("missing fixture image: %v", err)
	}
	a := assets[0]
	s.cp.ArticleLoop.Frames = []string{a.ID}
	s.cp.ArticleLoop.SeenFrames = []string{a.ID}
	catalog := map[string]domain.Citation{"f1": {ID: "f1", Kind: "video_frame", Label: "视频画面", SnapshotID: s.snapshot.ID, FrameID: a.ID, TimeMS: a.TimeMS}}
	draft := articleLoopDraft{Article: domain.Article{Sections: []domain.Section{{ID: "s1", Title: "课程目标"}}, Citations: map[string]domain.Citation{}}, Notes: map[string]loopFrameNote{}}
	receipt := &loopReceipt{Created: map[string]string{}}
	err = s.placeDeliveryFigures(context.Background(), &draft, []deliveryFigurePlacement{{SectionID: "s1", Figure: loopFigure{
		Frames: []string{"f1"}, Caption: courseV17PositionCaption, VisibleFacts: []string{"左侧列出五条编号目标"},
	}}}, receipt, catalog)
	if err != nil || len(draft.Article.Sections[0].Blocks) != 1 {
		t.Fatalf("figure could not be placed: %+v %v", receipt, err)
	}
	caption := draft.Article.Sections[0].Blocks[0].Caption
	if strings.Contains(caption, "左侧列出五条") || !strings.Contains(caption, "图中可见目标") {
		t.Fatalf("placement published unverified list position: %s", caption)
	}
}
