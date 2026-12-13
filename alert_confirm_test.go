package main

import (
	"io/fs"
	"strings"
	"testing"
)

// The type-to-confirm word must be click-to-select (#1): the shipped JS marks it
// select-all, and the shipped CSS must actually contain that utility.
func TestConfirmTextIsSelectAll(t *testing.T) {
	js, err := fs.ReadFile(assets, "dist/barecn.min.js")
	if err != nil {
		t.Fatalf("read dist/barecn.min.js: %v", err)
	}
	if !strings.Contains(string(js), "select-all") {
		t.Error("dist/barecn.min.js missing select-all on the confirmation text")
	}

	css, err := fs.ReadFile(assets, "dist/barecn.min.css")
	if err != nil {
		t.Fatalf("read dist/barecn.min.css: %v", err)
	}
	if !strings.Contains(string(css), ".select-all{") || !strings.Contains(string(css), "user-select:all") {
		t.Error("dist/barecn.min.css missing the .select-all utility")
	}
}
