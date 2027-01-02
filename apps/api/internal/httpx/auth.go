package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"snapkas/api/internal/auth"
)

// Accounts is what the handlers need from auth.
type Accounts interface {
	SignUp(ctx context.Context, email, password string) (auth.User, string, error)
	Login(ctx context.Context, email, password string) (auth.User, string, error)
	ChangePassword(ctx context.Context, user auth.User, current, next string) (string, error)
	Logout(ctx context.Context, token string) error
	UserFromSession(ctx context.Context, token string) (auth.User, error)
}

// Guard turns a handler that needs a user into one that checks the session.
type Guard func(func(http.ResponseWriter, *http.Request, auth.User)) http.HandlerFunc

// Cookie says how the browser keeps the session.
type Cookie struct {
	Name string
	// Secure keeps it off plain HTTP. It is off only on a laptop, which has no
	// HTTPS.
	Secure bool
}

// NewGuard returns a Guard over accounts.
func NewGuard(accounts Accounts, cookie Cookie) Guard {
	return func(next func(http.ResponseWriter, *http.Request, auth.User)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			user, err := accounts.UserFromSession(r.Context(), cookie.read(r))
			if err != nil {
				respond(w, http.StatusOK, nil, err)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			next(w, r, user)
		}
	}
}

func (c Cookie) read(r *http.Request) string {
	sent, err := r.Cookie(c.Name)
	if err != nil {
		return ""
	}
	return sent.Value
}

// write keeps token in the browser for maxAge seconds; a negative one removes it.
func (c Cookie) write(w http.ResponseWriter, token string, maxAge int) {
	http.SetCookie(w, &http.Cookie{ //nolint:gosec // Secure is explained above
		Name: c.Name, Value: token, Path: "/", MaxAge: maxAge,
		HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: c.Secure,
	})
}

// RegisterAuth adds sign-up, login, logout, a new password and "who am I".
func RegisterAuth(mux *http.ServeMux, accounts Accounts, cookie Cookie) {
	lifetime := int(auth.SessionLifetime.Seconds())
	enter := func(status int, action func(context.Context, string, string) (auth.User, string, error)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			var body struct{ Email, Password string }
			if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSONBytes)).Decode(&body); err != nil {
				writeJSON(w, http.StatusBadRequest, errorBody{"send an email and a password"})
				return
			}
			user, token, err := action(r.Context(), body.Email, body.Password)
			if errors.Is(err, nil) {
				cookie.write(w, token, lifetime)
			}
			respond(w, status, user, err)
		}
	}
	mux.HandleFunc("POST /auth/signup", enter(http.StatusCreated, accounts.SignUp))
	mux.HandleFunc("POST /auth/login", enter(http.StatusOK, accounts.Login))
	mux.HandleFunc("POST /auth/logout", func(w http.ResponseWriter, r *http.Request) {
		err := accounts.Logout(r.Context(), cookie.read(r))
		cookie.write(w, "", -1)
		respond(w, http.StatusOK, struct{}{}, err)
	})
	mux.HandleFunc("POST /auth/password", NewGuard(accounts, cookie)(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var body struct{ Current, Next string }
		if !readJSON(w, r, &body) {
			return
		}
		token, err := accounts.ChangePassword(r.Context(), user, body.Current, body.Next)
		if err == nil {
			cookie.write(w, token, lifetime)
		}
		respond(w, http.StatusOK, struct{}{}, err)
	}))
	// Being signed out is an answer here, not an error, so a visitor's console
	// stays clean.
	mux.HandleFunc("GET /me", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		user, err := accounts.UserFromSession(r.Context(), cookie.read(r))
		if errors.Is(err, auth.ErrNoSession) {
			writeJSON(w, http.StatusOK, nil)
			return
		}
		respond(w, http.StatusOK, user, err)
	})
}
