package media

import (
	"context"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"testing"
	"time"
)

func fakeTimelineCommand(t *testing.T, sceneError bool) timelineCommand {
	t.Helper()
	return func(_ context.Context, name string, args, _ []string, _ int) ([]byte, []byte, bool, error) {
		if name == "tesseract" {
			if slices.Contains(args, "--list-langs") {
				return []byte("List of available languages:\neng\nchi_sim\n"), nil, false, nil
			}
			return []byte("VISIBLE ERROR 42"), nil, false, nil
		}
		if slices.Contains(args, "-skip_frame") {
			log := []byte("lavfi.scd.score: 4.0, lavfi.scd.time: 5.0\nlavfi.scd.score: 0.2, lavfi.scd.time: 45.0\n")
			if sceneError {
				return nil, log, false, errors.New("scan interrupted")
			}
			return nil, log, false, nil
		}
		idx := slices.Index(args, "-ss")
		if idx < 0 {
			t.Fatal("missing frame seek")
		}
		seconds, err := strconv.ParseFloat(args[idx+1], 64)
		if err != nil {
			t.Fatal(err)
		}
		file, err := os.Create(args[len(args)-1])
		if err != nil {
			t.Fatal(err)
		}
		img := image.NewGray(image.Rect(0, 0, 90, 80))
		for y := 0; y < 80; y++ {
			for x := 0; x < 90; x++ {
				img.SetGray(x, y, color.Gray{Y: uint8(x * 2)})
			}
		}
		if err = jpeg.Encode(file, img, nil); err != nil {
			t.Fatal(err)
		}
		file.Close()
		return nil, []byte(fmt.Sprintf("n: 0 pts_time:%.3f", seconds)), false, nil
	}
}

func TestVisualTimelineKeepsIndependentAnchorsAndSimilarFrames(t *testing.T) {
	work := t.TempDir()
	if err := os.WriteFile(filepath.Join(work, "tesseract"), []byte("fake"), 0755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", work)
	got, err := scanVisualTimeline(context.Background(), "input", 90000, work, fakeTimelineCommand(t, false))
	if err != nil {
		t.Fatal(err)
	}
	if got.SceneStatus != "complete" || got.SceneSampling != "keyframes_only" || got.OCRStatus != "complete" || got.OCRCompleted != 5 {
		t.Fatalf("wrong scan status: %+v", got)
	}
	want := []int64{500, 5500, 30500, 45500, 60500}
	if len(got.Cues) != len(want) {
		t.Fatalf("lost candidates: %+v", got.Cues)
	}
	for i, cue := range got.Cues {
		if cue.TimeMS != want[i] || cue.ObservedTimeMS == nil || *cue.ObservedTimeMS != want[i] || cue.OCR != "VISIBLE ERROR 42" {
			t.Fatalf("incorrect cue %d: %+v", i, cue)
		}
		if i > 0 && !cue.SimilarToPrior {
			t.Fatalf("similarity not recorded: %+v", cue)
		}
	}
	files, err := os.ReadDir(work)
	if err != nil || len(files) != 1 || files[0].Name() != "tesseract" {
		t.Fatalf("temporary frames not removed: %v %v", files, err)
	}
}

func TestVisualTimelineReportsPartialAndUnavailable(t *testing.T) {
	work := t.TempDir()
	t.Setenv("PATH", work)
	got, err := scanVisualTimeline(context.Background(), "input", 90000, work, fakeTimelineCommand(t, true))
	if err != nil {
		t.Fatal(err)
	}
	if got.SceneStatus != "partial" || got.OCRStatus != "unavailable" || got.OCRCompleted != 0 {
		t.Fatalf("missing coverage boundary: %+v", got)
	}
	if len(got.Cues) != 5 {
		t.Fatalf("anchors lost after scan failure: %+v", got.Cues)
	}
}

func TestVisualTimelineRejectsDecodedTimeOutsideSource(t *testing.T) {
	cue := VisualCue{TimeMS: 59000}
	run := func(context.Context, string, []string, []string, int) ([]byte, []byte, bool, error) {
		return nil, []byte("n: 0 pts_time:61.0"), false, nil
	}
	if inspectTimelineCue(context.Background(), "input", t.TempDir(), &cue, 60000, "eng", run) || cue.ObservedTimeMS != nil || cue.OCRStatus != "frame_time_outside_source" {
		t.Fatalf("out-of-range PTS must not acquire OCR authority: %+v", cue)
	}
}

func TestVisualTimelineSamplingSpansLongVideo(t *testing.T) {
	cues := make([]VisualCue, 200)
	for i := range cues {
		cues[i] = VisualCue{TimeMS: int64(i) * 1000, Reason: "periodic"}
	}
	indexes := timelineSampleIndexes(cues, 64)
	if len(indexes) != 64 || indexes[0] > 8 || indexes[len(indexes)-1] < 190 {
		t.Fatalf("uneven or incomplete selection: %v", indexes)
	}
	order := spreadIndexOrder(indexes)
	if len(order) != len(indexes) || order[0] < 80 || order[0] > 120 || slices.Equal(order, indexes) {
		t.Fatalf("processing does not spread early work: %v", order)
	}
}

func TestVisualWindowChangesUseRelativeTimeAndRejectTruncation(t *testing.T) {
	run := func(_ context.Context, name string, args, _ []string, _ int) ([]byte, []byte, bool, error) {
		if name != "ffmpeg" || slices.Contains(args, "-skip_frame") || !slices.Contains(args, "fps=2,scale=320:-2,scdet=t=0.1:sc_pass=1") {
			t.Fatalf("window should sample decoded frames more densely: %v", args)
		}
		return nil, []byte("lavfi.scd.score: 4.0, lavfi.scd.time: 5.0\nlavfi.scd.score: 0.2, lavfi.scd.time: 45.0\n"), false, nil
	}
	got, err := scanVisualWindow(context.Background(), "input", 60000, 120000, run)
	if err != nil || len(got) != 2 || got[0].TimeMS != 65250 || got[1].TimeMS != 105250 || got[1].Reason != "subtle_change" {
		t.Fatalf("window timestamps were not mapped to the video: %+v %v", got, err)
	}
	truncated := func(context.Context, string, []string, []string, int) ([]byte, []byte, bool, error) {
		return nil, nil, true, nil
	}
	if _, err = scanVisualWindow(context.Background(), "input", 0, 60000, truncated); err == nil {
		t.Fatal("truncated scan must not appear complete")
	}
}

func TestVisualTimelineSyntheticFFmpegDetectsSmallChange(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg unavailable")
	}
	work := t.TempDir()
	for i := 0; i < 3; i++ {
		img := image.NewRGBA(image.Rect(0, 0, 640, 360))
		draw.Draw(img, img.Bounds(), image.White, image.Point{}, draw.Src)
		if i >= 1 {
			draw.Draw(img, image.Rect(290, 160, 350, 180), image.Black, image.Point{}, draw.Src)
		}
		if i == 2 {
			draw.Draw(img, image.Rect(80, 80, 560, 280), image.Black, image.Point{}, draw.Src)
		}
		f, err := os.Create(filepath.Join(work, fmt.Sprintf("%d.png", i)))
		if err != nil {
			t.Fatal(err)
		}
		if err = png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
		f.Close()
	}
	args := []string{"-nostdin", "-v", "error", "-y"}
	for i := 0; i < 3; i++ {
		args = append(args, "-loop", "1", "-framerate", "2", "-t", "8", "-i", filepath.Join(work, fmt.Sprintf("%d.png", i)))
	}
	video := filepath.Join(work, "synthetic.mp4")
	args = append(args, "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]", "-map", "[v]", "-c:v", "libx264", "-threads", "2", "-g", "4", "-sc_threshold", "0", "-pix_fmt", "yuv420p", video)
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	if out, err := exec.CommandContext(ctx, "ffmpeg", args...).CombinedOutput(); err != nil {
		t.Fatalf("synthetic video: %v %s", err, out)
	}
	got, err := ScanVisualTimelineFile(ctx, video, 24000, work)
	if err != nil || got.SceneStatus != "complete" {
		t.Fatalf("scan failed: %+v %v", got, err)
	}
	if !slices.ContainsFunc(got.Cues, func(c VisualCue) bool { return c.Reason == "subtle_change" && c.TimeMS >= 8000 && c.TimeMS < 10000 }) {
		t.Fatalf("small slide change was missed: %+v", got.Cues)
	}
}
