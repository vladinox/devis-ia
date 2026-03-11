# 🔨 DevisIA — Guide de déploiement

## Ce que contient ce dossier

```
devis-ia/
├── pages/
│   ├── index.jsx        ← L'application complète
│   ├── _app.js          ← Fichier Next.js obligatoire
│   └── api/
│       └── chat.js      ← Le proxy qui sécurise ta clé API
├── styles/
│   └── globals.css      ← Styles de base
├── package.json         ← Dépendances
└── README.md            ← Ce fichier
```

---

## 🚀 Déploiement en 4 étapes (30 minutes)

### ÉTAPE 1 — Créer ta clé API Anthropic

1. Va sur **https://console.anthropic.com**
2. Crée un compte (email + mot de passe)
3. Va dans **"API Keys"** → clique **"Create Key"**
4. Donne un nom (ex: "DevisIA") → clique **"Create Key"**
5. **COPIE la clé** (elle commence par `sk-ant-...`) — tu ne pourras plus la voir après !
6. Garde-la précieusement dans un bloc-notes

> 💳 Tu devras ajouter une carte bancaire. Le coût est d'environ 0,003€ par devis généré.

---

### ÉTAPE 2 — Mettre le code sur GitHub

1. Va sur **https://github.com** → crée un compte
2. Clique sur **"New repository"** (bouton vert)
3. Nom du projet : `devis-ia` → clique **"Create repository"**
4. Clique sur **"uploading an existing file"**
5. **Glisse-dépose TOUS les fichiers** de ce dossier (respecte la structure des sous-dossiers)
6. Clique **"Commit changes"**

---

### ÉTAPE 3 — Déployer sur Vercel

1. Va sur **https://vercel.com** → connecte-toi avec ton compte GitHub
2. Clique **"Add New Project"**
3. Sélectionne ton repo **devis-ia**
4. Vercel détecte automatiquement que c'est un projet Next.js
5. Clique **"Deploy"** → attends 2 minutes

---

### ÉTAPE 4 — Ajouter ta clé API sur Vercel

1. Dans ton projet Vercel, va dans **Settings → Environment Variables**
2. Clique **"Add New"**
3. Name : `ANTHROPIC_API_KEY`
4. Value : colle ta clé `sk-ant-...`
5. Clique **"Save"**
6. Va dans **Deployments** → clique **"Redeploy"** sur le dernier déploiement

✅ **C'est tout !** Ton app est en ligne sur une URL du type `https://devis-ia.vercel.app`

---

## 💰 Coûts estimés

| Usage | Coût API Anthropic |
|---|---|
| 100 devis/mois | ~3€ |
| 500 devis/mois | ~15€ |
| 2000 devis/mois | ~60€ |

Avec 20 artisans à 49€/mois = **980€/mois de revenus** pour ~15-30€ de coûts API.

---

## 🌐 Donner un vrai nom de domaine (optionnel)

1. Achète un domaine sur **OVH** ou **Namecheap** (~10€/an) ex: `devis-ia.fr`
2. Dans Vercel → **Settings → Domains** → ajoute ton domaine
3. Suis les instructions DNS (5 minutes)

---

## ❓ En cas de problème

- L'app affiche "Clé API manquante" → Vérifie l'étape 4 et redéploie
- L'app ne charge pas → Vérifie que tous les fichiers sont bien uploadés sur GitHub
- Erreur au déploiement → Vérifie que `package.json` est à la racine du repo
