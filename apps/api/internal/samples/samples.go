// Package samples holds drawn pictures of receipts and wallet histories, with
// the right answer for each. Every name and amount in them is invented.
//
// pages/ has the drawings as web pages, pictures/ what a phone would send, and
// answers.json what a reader should make of them.
package samples

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"sync"
)

//go:embed answers.json
var file []byte

// All returns the right answers by picture name, in the shape a model gives.
var All = sync.OnceValue(func() map[string]json.RawMessage {
	var answers map[string]json.RawMessage
	if err := json.Unmarshal(file, &answers); err != nil {
		panic(fmt.Sprintf("samples: answers.json: %v", err)) // built in, so a test sees it first
	}
	return answers
})

// Answer returns the right answer for the picture with this file name.
func Answer(name string) (json.RawMessage, bool) {
	raw, ok := All()[name]
	return raw, ok
}
