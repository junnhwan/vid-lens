package investigator

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"vidlens/internal/domain"
)

// A repeated identical display title has no authority over article data. Keep
// strict duplicate rejection for every other key, including nested objects.
func deliveryDeduplicateActivityTitle(raw []byte) ([]byte, bool, error) {
	return deliveryRepairActivityTitle(raw, false)
}

// An ambiguous display-only title can be omitted entirely. Never choose a
// conflicting value, and keep business fields and nested objects strict.
func deliveryDropAmbiguousActivityTitle(raw []byte) ([]byte, bool, error) {
	return deliveryRepairActivityTitle(raw, true)
}

func deliveryRepairActivityTitle(raw []byte, dropAmbiguous bool) ([]byte, bool, error) {
	d := json.NewDecoder(bytes.NewReader(raw))
	start, err := d.Token()
	if err != nil || start != json.Delim('{') {
		return nil, false, errors.New("expected complete JSON object")
	}
	fields := map[string]json.RawMessage{}
	changed := false
	discardTitle := false
	for d.More() {
		token, err := d.Token()
		if err != nil {
			return nil, false, err
		}
		key, ok := token.(string)
		if !ok {
			return nil, false, errors.New("invalid JSON key")
		}
		var value json.RawMessage
		if err = d.Decode(&value); err != nil {
			return nil, false, err
		}
		if err = loopUniqueJSON(value); err != nil {
			return nil, false, err
		}
		if previous, exists := fields[key]; exists {
			var first, second string
			previous, value = bytes.TrimSpace(previous), bytes.TrimSpace(value)
			if key != "activity_title" || len(previous) == 0 || previous[0] != '"' || len(value) == 0 || value[0] != '"' || json.Unmarshal(previous, &first) != nil || json.Unmarshal(value, &second) != nil || (first != second && !dropAmbiguous) {
				return nil, false, fmt.Errorf("duplicate JSON key at $.%s", key)
			}
			discardTitle = discardTitle || first != second
			changed = true
			continue
		}
		fields[key] = value
	}
	end, err := d.Token()
	if err != nil || end != json.Delim('}') {
		return nil, false, errors.New("incomplete object")
	}
	if _, err = d.Token(); err != io.EOF {
		return nil, false, errors.New("expected one complete JSON value")
	}
	if !changed {
		return raw, false, nil
	}
	if discardTitle {
		delete(fields, "activity_title")
	}
	return domain.JSON(fields), true, nil
}

// Redundant containers may repeat exactly the citations already attached to
// every table row or list item. Remove only those repetitions and a false
// table-only 'ordered' flag; never infer, add, or discard a unique source.
func deliveryNormalizeRedundantFields(raw []byte) ([]byte, []string, error) {
	if err := loopUniqueJSON(raw); err != nil {
		return nil, nil, err
	}
	var top map[string]json.RawMessage
	if err := json.Unmarshal(raw, &top); err != nil {
		return nil, nil, err
	}
	var sections []json.RawMessage
	if len(top["sections"]) == 0 || json.Unmarshal(top["sections"], &sections) != nil {
		return raw, nil, nil
	}
	changes := []string{}
	for i, sectionRaw := range sections {
		var section map[string]json.RawMessage
		if json.Unmarshal(sectionRaw, &section) != nil {
			continue
		}
		var content []json.RawMessage
		if json.Unmarshal(section["content"], &content) != nil {
			continue
		}
		for j, blockRaw := range content {
			var block map[string]json.RawMessage
			if json.Unmarshal(blockRaw, &block) != nil {
				continue
			}
			for _, kind := range []string{"table", "list"} {
				var nested map[string]json.RawMessage
				if len(block[kind]) == 0 || json.Unmarshal(block[kind], &nested) != nil || nested == nil {
					continue
				}
				path := fmt.Sprintf("/sections/%d/content/%d/%s", i, j, kind)
				if kind == "table" && bytes.Equal(bytes.TrimSpace(nested["ordered"]), []byte("false")) {
					delete(nested, "ordered")
					changes = append(changes, path+"/ordered")
				}
				children := "rows"
				if kind == "list" {
					children = "items"
				}
				if sameChildCitationSet(nested["sources"], nested[children]) {
					delete(nested, "sources")
					changes = append(changes, path+"/sources")
				}
				if sameChildCitationSet(block["sources"], nested[children]) {
					delete(block, "sources")
					changes = append(changes, fmt.Sprintf("/sections/%d/content/%d/sources", i, j))
				}
				block[kind] = domain.JSON(nested)
			}
			content[j] = domain.JSON(block)
		}
		section["content"] = domain.JSON(content)
		sections[i] = domain.JSON(section)
	}
	if len(changes) == 0 {
		return raw, nil, nil
	}
	top["sections"] = domain.JSON(sections)
	return domain.JSON(top), changes, nil
}

func sameChildCitationSet(extra, children json.RawMessage) bool {
	var parent []string
	var rows []map[string]json.RawMessage
	if len(extra) == 0 || json.Unmarshal(extra, &parent) != nil || len(parent) == 0 || json.Unmarshal(children, &rows) != nil || len(rows) == 0 {
		return false
	}
	want := map[string]bool{}
	for _, ref := range parent {
		if ref == "" {
			return false
		}
		want[ref] = true
	}
	got := map[string]bool{}
	for _, row := range rows {
		var refs []string
		if json.Unmarshal(row["sources"], &refs) != nil || len(refs) == 0 {
			return false
		}
		for _, ref := range refs {
			if ref == "" || !want[ref] {
				return false
			}
			got[ref] = true
		}
	}
	return len(got) == len(want)
}
