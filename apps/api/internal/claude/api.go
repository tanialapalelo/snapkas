package claude

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"

	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/anthropics/anthropic-sdk-go/v2/option"

	"snapkas/api/internal/extraction"
)

const (
	apiModel = "claude-haiku-5-5"
	// maxTokens fits extraction.MaxRows rows of about 100 each, and thinking,
	// which counts too.
	maxTokens = 8000
)

// NewAPI returns an Extractor that asks the Claude API with key. Each question
// is paid for, so set a monthly limit in the Claude Console.
func NewAPI(key string, opts ...option.RequestOption) *Extractor {
	client := anthropic.NewClient(append([]option.RequestOption{option.WithAPIKey(key)}, opts...)...)
	return &Extractor{api{client}.ask}
}

type api struct{ client anthropic.Client }

// ask sends one request and returns the JSON answer.
func (a api) ask(ctx context.Context, q question) ([]byte, error) {
	content := []anthropic.ContentBlockParamUnion{anthropic.NewTextBlock(q.text)}
	if q.photo != nil {
		photo := anthropic.NewImageBlockBase64(q.mediaType, base64.StdEncoding.EncodeToString(q.photo))
		content = append([]anthropic.ContentBlockParamUnion{photo}, content...)
	}
	answer, err := a.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     apiModel,
		MaxTokens: maxTokens,
		System:    []anthropic.TextBlockParam{{Text: q.system}},
		OutputConfig: anthropic.OutputConfigParam{
			Effort: anthropic.OutputConfigEffortLow,
			Format: anthropic.JSONOutputFormatParam{Schema: q.shape},
		},
		Messages: []anthropic.MessageParam{anthropic.NewUserMessage(content...)},
	})
	if ctx.Err() != nil {
		return nil, fmt.Errorf("ask Claude: %w", ctx.Err())
	}
	if err != nil {
		// The full error holds the request, and so the photo. Keep it out of the log.
		var refused *anthropic.Error
		if errors.As(err, &refused) {
			return nil, fmt.Errorf("ask Claude: the API answered %d", refused.StatusCode)
		}
		return nil, errors.New("ask Claude: the API could not be reached")
	}
	if answer.StopReason != anthropic.StopReasonEndTurn {
		return nil, fmt.Errorf("%w: model stopped with %q", extraction.ErrUnreadable, answer.StopReason)
	}
	for _, block := range answer.Content { // thinking may come first
		if text, ok := block.AsAny().(anthropic.TextBlock); ok {
			return []byte(text.Text), nil
		}
	}
	return nil, fmt.Errorf("%w: model gave no answer", extraction.ErrUnreadable)
}
