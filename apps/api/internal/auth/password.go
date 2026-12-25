package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"strings"

	"golang.org/x/crypto/argon2"
)

// argon2id parameters, the OWASP minimum recommendation.
const (
	argonMemoryKiB = 19 * 1024
	argonTime      = 2
	argonThreads   = 1
	keyLength      = 32
	saltLength     = 16
)

// maxHashing bounds memory: each hash takes argonMemoryKiB.
const maxHashing = 4

var hashing = make(chan struct{}, maxHashing)

var encoding = base64.RawStdEncoding

func derive(password string, salt []byte) []byte {
	hashing <- struct{}{}
	defer func() { <-hashing }()
	return argon2.IDKey([]byte(password), salt, argonTime, argonMemoryKiB, argonThreads, keyLength)
}

// hashPassword returns "salt$key", both base64.
func hashPassword(password string) string {
	salt := make([]byte, saltLength)
	_, _ = rand.Read(salt) // never fails since Go 1.24
	return encoding.EncodeToString(salt) + "$" + encoding.EncodeToString(derive(password, salt))
}

// decoy is checked when there is no user, so both cases take equally long.
var decoy = hashPassword("no such user")

func passwordMatches(password, hash string) bool {
	salt64, key64, ok := strings.Cut(hash, "$")
	if !ok {
		return false
	}
	salt, errSalt := encoding.DecodeString(salt64)
	key, errKey := encoding.DecodeString(key64)
	return errSalt == nil && errKey == nil && subtle.ConstantTimeCompare(derive(password, salt), key) == 1
}
