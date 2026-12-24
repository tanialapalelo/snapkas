// Package migrations holds the versioned SQL files, for goose and for tests.
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
