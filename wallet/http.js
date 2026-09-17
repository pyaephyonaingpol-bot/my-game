'use strict';

/**
 * Express routes for custodial TRON deposit wallets.
 * Dynamic-imports the ESM wallet module so server.js can stay CommonJS.
 */
function bearerToken(req) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  const match = String(header).match(/^Bearer\s+(\S+)/i);
  return match ? match[1] : '';
}

function sendWalletError(res, err) {
  const status = Number(err?.status) || (err?.code === 'hd_not_configured' ? 503 : 500);
  res.status(status).json({
    error: err?.code || 'wallet_error',
    message: err?.publicMessage || 'Wallet request failed.',
  });
}

function mount(app) {
  const load = () => import('./index.mjs');

  app.get('/api/wallet/health', async (_req, res) => {
    try {
      const wallet = await load();
      res.json(wallet.publicHealth());
    } catch (err) {
      console.error('wallet health failed');
      res.status(500).json({ error: 'wallet_unavailable' });
    }
  });

  const handleMe = async (req, res) => {
    try {
      const wallet = await load();
      const user = await wallet.authenticateUser(bearerToken(req));
      const payload = wallet.assertNoSecrets(await wallet.getWalletWithBalances(user.id));
      res.json(payload);
    } catch (err) {
      sendWalletError(res, err);
    }
  };

  app.get('/api/wallet/me', handleMe);
  app.post('/api/wallet/ensure', handleMe);
}

module.exports = { mount };
