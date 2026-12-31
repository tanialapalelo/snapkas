// Package reader picks who reads the photos.
package reader

import (
	"errors"
	"os/exec"

	"snapkas/api/internal/claude"
	"snapkas/api/internal/config"
	"snapkas/api/internal/extraction"
	"snapkas/api/internal/report"
)

// Reader reads photos and words the report summary.
type Reader interface {
	extraction.Extractor
	report.Writer
}

// New returns the reader that kind, a value of EXTRACTOR, stands for.
func New(kind, anthropicKey string) (Reader, error) {
	switch kind {
	case config.ExtractorFake:
		return extraction.Fake{}, nil
	case config.ExtractorAPI:
		return claude.NewAPI(anthropicKey), nil
	}
	command, err := exec.LookPath("claude")
	if err != nil {
		return nil, errors.New("the claude command is not installed: install Claude Code, or set EXTRACTOR to api or fake")
	}
	return claude.New(command), nil
}
