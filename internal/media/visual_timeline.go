package media

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"math/bits"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"vidlens/internal/domain"
)

// VisualTimeline is navigation, not evidence. OCR and scene detection may
// miss or misread content; only a separately delivered source frame can be
// cited as a visual observation.
type VisualTimeline struct {
	Revision        string      `json:"revision"`
	DurationMS      int64       `json:"duration_ms"`
	SceneStatus     string      `json:"scene_status"`
	SceneSampling   string      `json:"scene_sampling"`
	OCRStatus       string      `json:"ocr_status"`
	OCRLanguage     string      `json:"ocr_language,omitempty"`
	OCRAttempted    int         `json:"ocr_attempted"`
	OCRCompleted    int         `json:"ocr_completed"`
	CandidateCount  int         `json:"candidate_count"`
	DetectedChanges int         `json:"detected_changes"`
	RetainedChanges int         `json:"retained_changes"`
	AnchorInterval  int64       `json:"anchor_interval_ms"`
	Cues            []VisualCue `json:"cues"`
}

type VisualCue struct {
	TimeMS         int64   `json:"time_ms"`
	Reason         string  `json:"reason"`
	ChangeScore    float64 `json:"change_score,omitempty"`
	ObservedTimeMS *int64  `json:"observed_time_ms,omitempty"`
	OCR            string  `json:"ocr,omitempty"`
	OCRStatus      string  `json:"ocr_status"`
	SimilarToPrior bool    `json:"similar_to_prior,omitempty"`
	hash           uint64
	hasHash        bool
}

const (
	visualTimelineRevision = "visual-timeline-2026-11-07-v1"
	visualSceneLimit       = 96
	visualAnchorLimit      = 96
	visualOCRLimit         = 64
	visualSceneDuration    = 60 * time.Second
	visualOCRDuration      = 60 * time.Second
)

var visualSceneChange = regexp.MustCompile(`lavfi\.scd\.score:\s*([0-9.]+),\s*lavfi\.scd\.time:\s*([-0-9.]+)`)

type timelineChange struct {
	timeMS int64
	score  float64
}

type timelineCommand func(context.Context, string, []string, []string, int) ([]byte, []byte, bool, error)

func localTimelineCommand(work string) timelineCommand {
	return func(ctx context.Context, name string, args, env []string, limit int) ([]byte, []byte, bool, error) {
		log := &boundedBuffer{max: 4 << 20}
		out, err := commandOutputLoggedEnv(ctx, name, args, work, 3<<30, 0, log, limit, env)
		return out, log.Bytes(), log.Truncated(), err
	}
}

// ScanVisualTimelineFile is useful for an isolated, bounded inspection of an
// existing video. The caller owns work; no media assets or DB rows are created.
func ScanVisualTimelineFile(ctx context.Context, input string, durationMS int64, work string) (VisualTimeline, error) {
	if err := os.MkdirAll(work, 0700); err != nil {
		return VisualTimeline{}, err
	}
	return scanVisualTimeline(ctx, input, durationMS, work, localTimelineCommand(work))
}

// VisualTimeline persists one run-scoped result so a resumed writer doesn't
// silently repeat an expensive scan. All external processes share the media
// resource lane; already admitted older delivery revisions never call this.
func (s *Service) VisualTimeline(ctx context.Context, c domain.Claim) (VisualTimeline, error) {
	if c.Run.SnapshotID == nil {
		return VisualTimeline{}, errors.New("snapshot missing")
	}
	snap, err := s.Store.Snapshot(ctx, *c.Run.SnapshotID)
	if err != nil {
		return VisualTimeline{}, err
	}
	key := "visual-timeline:" + visualTimelineRevision
	op, err := s.Store.BeginOperation(ctx, c, key, "visual_timeline", map[string]any{"snapshot": snap.ID, "duration_ms": snap.DurationMS, "revision": visualTimelineRevision}, false)
	if err != nil {
		return VisualTimeline{}, err
	}
	if op.Status == "completed" {
		var saved VisualTimeline
		if json.Unmarshal(op.Result, &saved) != nil || saved.Revision != visualTimelineRevision || saved.DurationMS != snap.DurationMS {
			return VisualTimeline{}, errors.New("invalid visual timeline checkpoint")
		}
		return saved, nil
	}
	video, err := s.Store.Video(ctx, snap.ID)
	if err != nil {
		return VisualTimeline{}, ErrMediaMissing
	}
	input, err := s.Path(video.StorageKey)
	if err != nil {
		return VisualTimeline{}, err
	}
	if _, err = os.Stat(input); err != nil {
		return VisualTimeline{}, ErrMediaMissing
	}
	if err = s.Store.TouchVideo(ctx, c, video.ID); err != nil {
		return VisualTimeline{}, err
	}
	work, err := s.work(c)
	if err != nil {
		return VisualTimeline{}, err
	}
	local := localTimelineCommand(work)
	run := func(ctx context.Context, name string, args, env []string, limit int) ([]byte, []byte, bool, error) {
		child, release, e := s.Resources.Acquire(ctx, c, "ffmpeg")
		if e != nil {
			return nil, nil, false, e
		}
		defer release()
		return local(child, name, args, env, limit)
	}
	timeline, err := scanVisualTimeline(ctx, input, snap.DurationMS, work, run)
	if err != nil {
		return VisualTimeline{}, err
	}
	if err = s.Store.FinishOperation(ctx, c, key, timeline, "", nil); err != nil {
		return VisualTimeline{}, err
	}
	return timeline, nil
}

// VisualWindowChanges inspects a requested, bounded window more densely than
// the global keyframe pass. It does not itself create or deliver evidence.
func (s *Service) VisualWindowChanges(ctx context.Context, c domain.Claim, startMS, endMS int64) ([]VisualCue, error) {
	if c.Run.SnapshotID == nil || startMS < 0 || endMS <= startMS || endMS-startMS > 60000 {
		return nil, errors.New("invalid visual window")
	}
	snap, err := s.Store.Snapshot(ctx, *c.Run.SnapshotID)
	if err != nil {
		return nil, err
	}
	if endMS > snap.DurationMS {
		return nil, errors.New("visual window outside source")
	}
	video, err := s.Store.Video(ctx, snap.ID)
	if err != nil {
		return nil, ErrMediaMissing
	}
	input, err := s.Path(video.StorageKey)
	if err != nil {
		return nil, err
	}
	if err = s.Store.TouchVideo(ctx, c, video.ID); err != nil {
		return nil, err
	}
	work, err := s.work(c)
	if err != nil {
		return nil, err
	}
	child, release, err := s.Resources.Acquire(ctx, c, "ffmpeg")
	if err != nil {
		return nil, err
	}
	defer release()
	return scanVisualWindow(child, input, startMS, endMS, localTimelineCommand(work))
}

// ScanVisualWindowFile exposes the same bounded local investigation for an
// isolated quality comparison; the input is read-only and no assets are made.
func ScanVisualWindowFile(ctx context.Context, input string, startMS, endMS int64, work string) ([]VisualCue, error) {
	if startMS < 0 || endMS <= startMS || endMS-startMS > 60000 {
		return nil, errors.New("invalid visual window")
	}
	if err := os.MkdirAll(work, 0700); err != nil {
		return nil, err
	}
	return scanVisualWindow(ctx, input, startMS, endMS, localTimelineCommand(work))
}

func scanVisualWindow(ctx context.Context, input string, startMS, endMS int64, run timelineCommand) ([]VisualCue, error) {
	child, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	_, log, truncated, err := run(child, "ffmpeg", []string{"-nostdin", "-v", "info", "-threads", "2", "-ss", fmt.Sprintf("%.3f", float64(startMS)/1000), "-i", input, "-t", fmt.Sprintf("%.3f", float64(endMS-startMS)/1000), "-an", "-vf", "fps=2,scale=320:-2,scdet=t=0.1:sc_pass=1", "-filter_threads", "1", "-fps_mode", "passthrough", "-f", "null", "-"}, nil, 1024)
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	if err != nil || truncated {
		return nil, errors.New("bounded visual window scan unavailable")
	}
	cues := []VisualCue{}
	for _, m := range visualSceneChange.FindAllSubmatch(log, -1) {
		score, a := strconv.ParseFloat(string(m[1]), 64)
		seconds, b := strconv.ParseFloat(string(m[2]), 64)
		if a != nil || b != nil {
			continue
		}
		// The filter timestamps are relative to the seek; Inspect later records
		// the true decoded PTS. Move slightly past a transition when possible.
		t := startMS + int64(seconds*1000+0.5) + 250
		if t < startMS || t >= endMS {
			continue
		}
		reason := "subtle_change"
		if score >= 2 {
			reason = "scene"
		}
		cues = append(cues, VisualCue{TimeMS: t, Reason: reason, ChangeScore: score, OCRStatus: "not_sampled"})
	}
	return cues, nil
}

func scanVisualTimeline(ctx context.Context, input string, durationMS int64, work string, run timelineCommand) (VisualTimeline, error) {
	result := VisualTimeline{Revision: visualTimelineRevision, DurationMS: durationMS, SceneStatus: "unavailable", SceneSampling: "keyframes_only", OCRStatus: "unavailable", Cues: []VisualCue{}}
	if durationMS <= 0 {
		return result, errors.New("invalid video duration")
	}
	// Decoding only keyframes bounds CPU on long videos, but can miss cuts and
	// all content between keyframes. Fixed-time anchors are independent of it.
	scanCtx, cancel := context.WithTimeout(ctx, visualSceneDuration)
	_, log, truncated, scanErr := run(scanCtx, "ffmpeg", []string{"-nostdin", "-v", "info", "-threads", "2", "-skip_frame", "nokey", "-i", input, "-an", "-vf", "scale=320:-2,scdet=t=0.1:sc_pass=1", "-filter_threads", "1", "-fps_mode", "passthrough", "-f", "null", "-"}, nil, 1024)
	cancel()
	if ctx.Err() != nil {
		return result, ctx.Err()
	}
	if scanErr == nil && !truncated {
		result.SceneStatus = "complete"
	} else if len(log) > 0 {
		result.SceneStatus = "partial"
	}
	strong, subtle := []timelineChange{}, []timelineChange{}
	for _, m := range visualSceneChange.FindAllSubmatch(log, -1) {
		score, scoreErr := strconv.ParseFloat(string(m[1]), 64)
		seconds, timeErr := strconv.ParseFloat(string(m[2]), 64)
		if scoreErr != nil || timeErr != nil {
			continue
		}
		// Sample just after the detected change when possible. This is only a
		// navigation time; the later extraction records its actual decoded PTS.
		t := int64(seconds*1000+0.5) + 500
		if t >= 0 && t < durationMS {
			change := timelineChange{timeMS: t, score: score}
			if score >= 2 {
				strong = append(strong, change)
			} else {
				subtle = append(subtle, change)
			}
		}
	}
	result.DetectedChanges = len(strong) + len(subtle)
	anchors := make([]int64, 0)
	interval := max(int64(30000), (durationMS+visualAnchorLimit-1)/visualAnchorLimit)
	result.AnchorInterval = interval
	for t := min(int64(500), durationMS-1); t < durationMS; t += interval {
		anchors = append(anchors, t)
	}
	for _, t := range anchors {
		result.Cues = append(result.Cues, VisualCue{TimeMS: t, Reason: "periodic", OCRStatus: "not_sampled"})
	}
	strongLimit, subtleLimit := min(len(strong), visualSceneLimit/2), min(len(subtle), visualSceneLimit/2)
	spare := visualSceneLimit - strongLimit - subtleLimit
	extraStrong := min(spare, len(strong)-strongLimit)
	strongLimit += extraStrong
	spare -= extraStrong
	subtleLimit += min(spare, len(subtle)-subtleLimit)
	for _, group := range []struct {
		reason string
		values []timelineChange
		limit  int
	}{{"scene", strong, strongLimit}, {"subtle_change", subtle, subtleLimit}} {
		for _, change := range evenlySpaced(group.values, group.limit) {
			result.Cues = append(result.Cues, VisualCue{TimeMS: change.timeMS, Reason: group.reason, ChangeScore: change.score, OCRStatus: "not_sampled"})
			result.RetainedChanges++
		}
	}
	slices.SortStableFunc(result.Cues, func(a, b VisualCue) int { return cmpInt64(a.TimeMS, b.TimeMS) })
	result.CandidateCount = len(result.Cues)

	ocrCtx, stopOCR := context.WithTimeout(ctx, visualOCRDuration)
	defer stopOCR()
	if _, e := exec.LookPath("tesseract"); e == nil {
		out, _, _, e := run(ocrCtx, "tesseract", []string{"--list-langs"}, []string{"OMP_THREAD_LIMIT=1"}, 4096)
		if e == nil {
			result.OCRLanguage = visualOCRLanguage(string(out))
		}
	}
	if result.OCRLanguage != "" {
		result.OCRStatus = "complete"
	}
	indexes := timelineSampleIndexes(result.Cues, visualOCRLimit)
	for _, i := range spreadIndexOrder(indexes) {
		if ocrCtx.Err() != nil {
			break
		}
		cue := &result.Cues[i]
		result.OCRAttempted++
		if inspectTimelineCue(ocrCtx, input, work, cue, durationMS, result.OCRLanguage, run) {
			result.OCRCompleted++
		}
	}
	if ctx.Err() != nil {
		return result, ctx.Err()
	}
	if result.OCRLanguage != "" && (result.OCRAttempted < len(result.Cues) || result.OCRCompleted < result.OCRAttempted) {
		result.OCRStatus = "partial"
	}
	var prior *VisualCue
	for i := range result.Cues {
		cue := &result.Cues[i]
		if cue.hasHash {
			cue.SimilarToPrior = prior != nil && bits.OnesCount64(prior.hash^cue.hash) <= 5
			prior = cue
		}
	}
	return result, nil
}

func inspectTimelineCue(ctx context.Context, input, work string, cue *VisualCue, durationMS int64, lang string, run timelineCommand) bool {
	file := filepath.Join(work, "timeline-"+domain.ID()+".jpg")
	defer os.Remove(file) // Only this invocation's temporary file.
	frameCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	_, log, truncated, err := run(frameCtx, "ffmpeg", []string{"-nostdin", "-v", "info", "-threads", "2", "-ss", fmt.Sprintf("%.3f", float64(cue.TimeMS)/1000), "-copyts", "-i", input, "-an", "-vf", "showinfo,scale=w='min(1600,iw)':h='min(1600,ih)':force_original_aspect_ratio=decrease", "-filter_threads", "1", "-frames:v", "1", "-threads", "2", "-q:v", "3", "-y", file}, nil, 1024)
	cancel()
	if err != nil || truncated {
		cue.OCRStatus = "frame_failed"
		return false
	}
	m := ptsTime.FindSubmatch(log)
	if len(m) != 2 {
		cue.OCRStatus = "frame_time_missing"
		return false
	}
	seconds, err := strconv.ParseFloat(string(m[1]), 64)
	if err != nil || seconds < 0 {
		cue.OCRStatus = "frame_time_missing"
		return false
	}
	actual := int64(seconds*1000 + 0.5)
	if actual >= durationMS {
		cue.OCRStatus = "frame_time_outside_source"
		return false
	}
	cue.ObservedTimeMS = &actual
	f, err := os.Open(file)
	if err != nil {
		cue.OCRStatus = "frame_failed"
		return false
	}
	img, _, err := image.Decode(f)
	f.Close()
	if err != nil {
		cue.OCRStatus = "frame_failed"
		return false
	}
	cue.hash, cue.hasHash = visualDifferenceHash(img), true
	if lang == "" {
		cue.OCRStatus = "unavailable"
		return false
	}
	textCtx, stop := context.WithTimeout(ctx, 4*time.Second)
	out, _, _, err := run(textCtx, "tesseract", []string{file, "stdout", "-l", lang, "--psm", "11"}, []string{"OMP_THREAD_LIMIT=1"}, 16<<10)
	stop()
	if err != nil {
		cue.OCRStatus = "failed"
		return false
	}
	text := strings.Join(strings.Fields(string(out)), " ")
	if r := []rune(text); len(r) > 240 {
		text = string(r[:240])
	}
	if !utf8.ValidString(text) {
		text = strings.ToValidUTF8(text, "")
	}
	cue.OCR, cue.OCRStatus = text, "complete"
	return true
}

func visualOCRLanguage(output string) string {
	available := map[string]bool{}
	for _, line := range strings.Split(output, "\n") {
		available[strings.TrimSpace(line)] = true
	}
	if available["eng"] && available["chi_sim"] {
		return "eng+chi_sim"
	}
	if available["eng"] {
		return "eng"
	}
	if available["chi_sim"] {
		return "chi_sim"
	}
	return ""
}

func visualDifferenceHash(img image.Image) uint64 {
	b := img.Bounds()
	var hash uint64
	for y := 0; y < 8; y++ {
		for x := 0; x < 8; x++ {
			gray := func(px int) uint32 {
				r, g, bl, _ := img.At(b.Min.X+(2*px+1)*b.Dx()/18, b.Min.Y+(2*y+1)*b.Dy()/16).RGBA()
				return 299*r + 587*g + 114*bl
			}
			hash <<= 1
			if gray(x) > gray(x+1) {
				hash |= 1
			}
		}
	}
	return hash
}

func cmpInt64(a, b int64) int {
	if a < b {
		return -1
	}
	if a > b {
		return 1
	}
	return 0
}

func evenlySpaced[T any](values []T, limit int) []T {
	if len(values) <= limit {
		return values
	}
	out := make([]T, 0, limit)
	for i := 0; i < limit; i++ {
		out = append(out, values[(2*i+1)*len(values)/(2*limit)])
	}
	return out
}

func timelineSampleIndexes(cues []VisualCue, limit int) []int {
	groups := [3][]int{}
	for i, c := range cues {
		group := 0
		if c.Reason == "scene" {
			group = 1
		} else if c.Reason == "subtle_change" {
			group = 2
		}
		groups[group] = append(groups[group], i)
	}
	out := make([]int, 0, limit)
	for _, g := range groups {
		n := min(len(g), limit/len(groups))
		for i := 0; i < n; i++ {
			out = append(out, g[(2*i+1)*len(g)/(2*n)])
		}
	}
	// If one class is scarce, spread the remaining slots across the other
	// class rather than favoring the beginning of a long video.
	remaining := []int{}
	for i := range cues {
		if !slices.Contains(out, i) {
			remaining = append(remaining, i)
		}
	}
	n := min(limit-len(out), len(remaining))
	for i := 0; i < n; i++ {
		out = append(out, remaining[(2*i+1)*len(remaining)/(2*n)])
	}
	slices.Sort(out)
	return out
}

func spreadIndexOrder(values []int) []int {
	type part struct{ start, end int }
	queue := []part{{0, len(values)}}
	out := make([]int, 0, len(values))
	for len(queue) > 0 {
		p := queue[0]
		queue = queue[1:]
		if p.start >= p.end {
			continue
		}
		m := p.start + (p.end-p.start)/2
		out = append(out, values[m])
		queue = append(queue, part{p.start, m}, part{m + 1, p.end})
	}
	return out
}
