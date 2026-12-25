
const express = require('express');
const crypto = require('crypto');
const ExcelJS = require('exceljs');
const calc = require('./public/calc.js');

const USERS = {
  justice: {
    name: 'Justice',
    role: 'admin',
    pass: process.env.PASS_JUSTICE
  },
  delice: {
    name: 'Delice',
    role: 'lecture',
    pass: process.env.PASS_DELICE
  },
  christian: {
    name: 'Christian',
    role: 'lecture',
    pass: process.env.PASS_CHRISTIAN
  }
};

const SECRET = process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');

const REPO = process.env.GITHUB_REPO;
const TOKEN = process.env.GITHUB_TOKEN;

if (!REPO || !TOKEN) {
  throw new Error('GITHUB_REPO ou GITHUB_TOKEN manquant');
}

if (!/^[^/]+\/[^/]+$/.test(REPO)) {
  throw new Error('GITHUB_REPO doit être au format utilisateur/maajabu-data');
}

const API_URL =
  `https://api.github.com/repos/${REPO}/contents/data.json`;

const log = (...m) =>
  console.log(new Date().toISOString(), ...m);

// Historique temporaire en mémoire
const logs = [];

function journal(who, action) {
  log(who, action);

  logs.unshift({
    quand: new Date().toISOString(),
    who: String(who).slice(0, 30),
    action
  });

  if (logs.length > 500) logs.pop();
}

// Communication avec GitHub
async function githubRequest(method, body) {
  const response = await fetch(API_URL, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok && response.status !== 404) {
    throw new Error(
      `GitHub API ${response.status}: ${result.message || 'Erreur inconnue'}`
    );
  }

  return { status: response.status, result };
}

// Lire data.json
async function readGitHubData() {
  const { status, result } =
    await githubRequest('GET');

  if (status === 404) {
    return { data: {}, sha: null };
  }

  let data;

  try {
    data = JSON.parse(
      Buffer.from(result.content, 'base64').toString('utf8')
    );
  } catch {
    throw new Error('Le fichier data.json est invalide');
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Format incorrect dans data.json');
  }

  return {
    data,
    sha: result.sha
  };
}

// Modifier data.json avec gestion des conflits
async function updateGitHubData(modifier) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await readGitHubData();

    const updated = modifier({ ...current.data });

    const body = {
      message: 'Mise à jour des données SHOP MAAJABU',
      content: Buffer.from(
        JSON.stringify(updated, null, 2)
      ).toString('base64')
    };

    if (current.sha) {
      body.sha = current.sha;
    }

    try {
      const { status } = await githubRequest('PUT', body);

      if (status === 200 || status === 201) {
        return updated;
      }
    } catch (error) {
      if (
        attempt === 4 ||
        !/GitHub API (409|422)/.test(error.message)
      ) {
        throw error;
      }

      log('Conflit GitHub, nouvelle tentative', attempt + 1);
    }
  }

  throw new Error('Impossible de sauvegarder les données après 5 tentatives');
}

// Base de données GitHub
const db = {
  init: async () => {
    await readGitHubData();
    log('Connexion GitHub réussie :', REPO);
  },

  all: async () => {
    const { data } = await readGitHubData();
    return data;
  },

  set: (key, value) =>
    updateGitHubData(data => {
      data[key] = value;
      return data;
    }),

  del: key =>
    updateGitHubData(data => {
      delete data[key];
      return data;
    })
};

for (const u of Object.values(USERS)) {
  if (!u.pass) {
    console.warn('Mot de passe non défini pour ' + u.name);
  }
}

const hmac = s =>
  crypto.createHmac('sha256', SECRET)
    .update(s)
    .digest('base64url');

const same = (a, b) =>
  crypto.timingSafeEqual(
    Buffer.from(hmac(a)),
    Buffer.from(hmac(b))
  );

function auth(req, res, next) {
  const t = /(?:^|; )s=([^;]+)/.exec(
    req.headers.cookie || ''
  );

  const [id, exp, sig] =
    t ? t[1].split('.') : [];

  if (
    !sig ||
    !USERS[id] ||
    +exp < Date.now() ||
    !same(sig, hmac(id + '.' + exp))
  ) {
    return res.status(401).json({
      error: 'Connectez-vous'
    });
  }

  req.user = USERS[id];
  next();
}

const cookie = (res, v, age) =>
  res.set(
    'Set-Cookie',
    `s=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${process.env.RENDER ? '; Secure' : ''}`
  );

const app = express();
const tries = {};

app.use(express.json({ limit: '200kb' }));
app.use(express.static('public'));

app.use('/api', (q, res, next) => {
  const t = Date.now();
  const url = q.originalUrl;

  res.on('finish', () =>
    log(
      q.method,
      url,
      res.statusCode,
      q.user ? q.user.name : '-',
      (Date.now() - t) + 'ms'
    )
  );

  next();
});

const wrap = f => (q, r, n) =>
  Promise.resolve(f(q, r)).catch(n);

// Connexion
app.post('/api/login', (req, res) => {
  const id = String(req.body.name || '')
    .trim()
    .toLowerCase();

  const u = USERS[id];
  const t = tries[id] || { n: 0, until: 0 };

  if (t.until > Date.now()) {
    journal(id, 'connexion bloquée');

    return res.status(429).json({
      error: 'Trop d’essais. Attendez 5 minutes.'
    });
  }

  if (
    !u ||
    !u.pass ||
    !same(String(req.body.password || ''), u.pass)
  ) {
    if (u) {
      t.n++;

      if (t.n >= 5) {
        t.n = 0;
        t.until = Date.now() + 3e5;
      }

      tries[id] = t;
    }

    journal(id, 'connexion refusée');

    return res.status(401).json({
      error: 'Nom ou mot de passe incorrect.'
    });
  }

  delete tries[id];

  journal(u.name, 'connexion');

  req.user = u;

  const v = id + '.' + (Date.now() + 288e5);

  cookie(res, v + '.' + hmac(v), 28800);

  res.json({
    name: u.name,
    role: u.role
  });
});

// Déconnexion
app.post('/api/logout', (q, res) => {
  cookie(res, '', 0);
  res.json({});
});

// Lecture des données
app.get('/api/data', auth, wrap(async (req, res) => {
  res.json({
    user: {
      name: req.user.name,
      role: req.user.role
    },
    days: await db.all()
  });
}));

// Enregistrement d'une journée
app.put('/api/days/:date', auth, wrap(async (req, res) => {
  if (req.user.role !== 'admin') {
    journal(req.user.name, 'écriture refusée');

    return res.status(403).json({
      error: 'Lecture seule'
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.date)) {
    return res.status(400).json({
      error: 'Date invalide'
    });
  }

  await db.set(req.params.date, req.body);

  log('ENREGISTRÉ', req.params.date, 'par', req.user.name);

  journal(
    req.user.name,
    'journée ' + req.params.date + ' enregistrée'
  );

  res.json({});
}));

// Suppression d'une journée
app.delete('/api/days/:date', auth, wrap(async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Lecture seule'
    });
  }

  await db.del(req.params.date);

  journal(
    req.user.name,
    'journée ' + req.params.date + ' supprimée'
  );

  res.json({});
}));

// Export Excel
app.get('/api/excel', auth, wrap(async (req, res) => {
  const days = await db.all();
  const wb = new ExcelJS.Workbook();

  const paint = c => ({
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF' + c }
  });

  function sheet(name, cols) {
    const ws = wb.addWorksheet(name, {
      views: [{
        state: 'frozen',
        xSplit: 1,
        ySplit: 1
      }]
    });

    ws.columns = cols.map(h => ({
      header: h,
      width: 19
    }));

    const h = ws.getRow(1);
    h.height = 34;

    h.eachCell(c => {
      c.fill = paint('17224D');
      c.font = {
        bold: true,
        color: { argb: 'FFFFFFFF' }
      };
      c.alignment = {
        wrapText: true,
        vertical: 'middle'
      };
    });

    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: cols.length }
    };

    return ws;
  }

  const b = sheet('Bilan', [
    'Date',
    'Mobile money FC',
    'Caisse FC',
    'Crédits FC',
    'Mouchoirs FC',
    'Accessoires FC',
    'Dettes FC',
    'TOTAL FC',
    'Taux',
    'TOTAL $'
  ]);

  const d = sheet('Dettes', [
    'Date',
    'Client',
    'Dette',
    'Payé',
    'Reste'
  ]);

  const colors = [
    'DDEBF7',
    'E2F0D9',
    'FFF2CC',
    'FCE4D6',
    'EDE2F6',
    'FADBD8',
    'FFD966',
    'FFFFFF',
    'C6EFCE'
  ];

  const style = (row, cs) => row.eachCell((c, i) => {
    if (cs) c.fill = paint(cs[i - 2] || 'F2F2F2');
    c.numFmt = '#,##0';
  });

  Object.keys(days).sort().forEach(k => {
    const o = days[k];
    const r = calc(o);
    const n = b.rowCount + 1;

    const row = b.addRow([
      k,
      r.mob,
      r.cai,
      r.cre,
      r.mou,
      r.acc,
      r.det,
      { formula: `SUM(B${n}:G${n})`, result: r.tot },
      +o.taux,
      {
        formula: `IF(I${n}>0,H${n}/I${n},0)`,
        result: r.usd
      }
    ]);

    style(row, colors);

    row.getCell(10).numFmt = '#,##0.00 "$"';

    (o.det || []).forEach(x => {
      const m = d.rowCount + 1;

      style(d.addRow([
        k,
        String(x.n || ''),
        +x.i || 0,
        +x.p || 0,
        {
          formula: `C${m}-D${m}`,
          result: (+x.i || 0) - (+x.p || 0)
        }
      ]));
    });
  });

  journal(req.user.name, 'export Excel');

  res.attachment('Shop_Maajabu.xlsx');

  await wb.xlsx.write(res);
  res.end();
}));

// Historique des opérations
app.get('/api/logs', auth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Réservé à l’administrateur'
    });
  }

  res.json(logs.slice(0, 500));
});

// Gestion des erreurs
app.use((e, q, res, n) => {
  log(
    'ERREUR',
    q.method,
    q.originalUrl,
    e.code || '',
    e.message
  );

  res.status(500).json({
    error: 'Erreur du serveur' +
      (e.code ? ' (' + e.code + ')' : '')
  });
});

// Démarrage
(async () => {
  await db.init();

  if (process.env.SEED) {
    const existing = await db.all();

    if (!Object.keys(existing).length) {
      const seed = JSON.parse(process.env.SEED);

      for (const [k, v] of Object.entries(seed)) {
        await db.set(k, v);
      }
    }
  }

  app.listen(process.env.PORT || 8000, () => {
    console.log(
      'SHOP MAAJABU démarré sur le port',
      process.env.PORT || 8000
    );
  });
})();
