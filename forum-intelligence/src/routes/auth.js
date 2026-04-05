import { Router } from 'express';
import { google } from 'googleapis';
import { tokenStore } from '../database.js';

const router = Router();

function createOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/callback'
  );
}

const SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile'
];

// GET /auth/google — start OAuth2 flow
router.get('/google', (req, res) => {
  const oauth2Client = createOAuthClient();
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent'
  });
  res.redirect(authUrl);
});

// GET /auth/callback — OAuth2 callback
router.get('/callback', async (req, res) => {
  const { code, error } = req.query;

  if (error) {
    return res.redirect(`/?error=${encodeURIComponent(error)}`);
  }

  if (!code) {
    return res.redirect('/?error=no_code');
  }

  try {
    const oauth2Client = createOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    // Get user info
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data: userInfo } = await oauth2.userinfo.get();

    tokenStore.save({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
      email: userInfo.email,
      name: userInfo.name,
      picture: userInfo.picture
    });

    console.log(`[Auth] Login successful: ${userInfo.email}`);
    res.redirect('/?auth=success');
  } catch (err) {
    console.error('[Auth] Callback error:', err.message);
    res.redirect(`/?error=${encodeURIComponent(err.message)}`);
  }
});

// GET /auth/status — check auth state
router.get('/status', (req, res) => {
  const token = tokenStore.get();
  if (!token) {
    return res.json({ authenticated: false });
  }
  res.json({
    authenticated: true,
    email: token.email,
    name: token.name,
    picture: token.picture
  });
});

// POST /auth/logout
router.post('/logout', (req, res) => {
  tokenStore.clear();
  res.json({ success: true, message: 'Logged out' });
});

export function getAuthClient() {
  const token = tokenStore.get();
  if (!token) throw new Error('Not authenticated');

  const oauth2Client = createOAuthClient();
  oauth2Client.setCredentials({
    access_token: token.access_token,
    refresh_token: token.refresh_token,
    expiry_date: token.expiry_date
  });

  // Auto-refresh token if needed
  oauth2Client.on('tokens', (newTokens) => {
    const current = tokenStore.get();
    tokenStore.save({
      ...current,
      access_token: newTokens.access_token,
      expiry_date: newTokens.expiry_date,
      refresh_token: newTokens.refresh_token || current.refresh_token
    });
  });

  return oauth2Client;
}

export default router;
