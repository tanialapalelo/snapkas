package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"snapkas/api/internal/auth"
)

const sessionCookie = "snapkas_session"

// Accounts is what the handlers need from auth.
type Accounts interface {
	SignUp(ctx context.Context, email, password string) (auth.User, string, error)
	Login(ctx context.Context, email, password string) (auth.User, string, error)
	Logout(ctx context.Context, token string) error
	UserFromSession(ctx context.Context, token string) (auth.User, error)
}

// Guard turns a handler that needs a user into one that checks the session.
type Guard func(func(http.ResponseWriter, *http.Request, auth.User)) http.HandlerFunc

// NewGuard returns a Guard over accounts.
func NewGuard(accounts Accounts) Guard {
	return func(next func(http.ResponseWriter, *http.Request, auth.User)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			user, err := accounts.UserFromSession(r.Context(), sessionToken(r))
			if err != nil {
				respond(w, http.StatusOK, nil, err)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			next(w, r, user)
		}
	}
}

func sessionToken(r *http.Request) string {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return ""
	}
	return cookie.Value
}

// setSession writes the cookie; a negative maxAge removes it. secure is off
// only on a laptop, which has no HTTPS.
func setSession(w http.ResponseWriter, secure bool, token string, maxAge int) {
	http.SetCookie(w, &http.Cookie{ //nolint:gosec // see above
		Name: sessionCookie, Value: token, Path: "/", MaxAge: maxAge,
		HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: secure,
	})
}

// RegisterAuth adds sign-up, login, logout and "who am I". secureCookie keeps
// the session off plain HTTP.
func RegisterAuth(mux *http.ServeMux, accounts Accounts, secureCookie bool) {
	enter := func(status int, action func(context.Context, string, string) (auth.User, string, error)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			var body struct{ Email, Password string }
			if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSONBytes)).Decode(&body); err != nil {
				writeJSON(w, http.StatusBadRequest, errorBody{"send an email and a password"})
				return
			}
			user, token, err := action(r.Context(), body.Email, body.Password)
			if errors.Is(err, nil) {
				setSession(w, secureCookie, token, int(auth.SessionLifetime.Seconds()))
			}
			respond(w, status, user, err)
		}
	}
	mux.HandleFunc("POST /auth/signup", enter(http.StatusCreated, accounts.SignUp))
	mux.HandleFunc("POST /auth/login", enter(http.StatusOK, accounts.Login))
	mux.HandleFunc("POST /auth/logout", func(w http.ResponseWriter, r *http.Request) {
		err := accounts.Logout(r.Context(), sessionToken(r))
		setSession(w, secureCookie, "", -1)
		respond(w, http.StatusOK, struct{}{}, err)
	})
	// Being signed out is an answer here, not an error, so a visitor's console
	// stays clean.
	mux.HandleFunc("GET /me", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		user, err := accounts.UserFromSession(r.Context(), sessionToken(r))
		if errors.Is(err, auth.ErrNoSession) {
			writeJSON(w, http.StatusOK, nil)
			return
		}
		respond(w, http.StatusOK, user, err)
	})
}
