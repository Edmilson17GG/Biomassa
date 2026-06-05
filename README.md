# EG Biomassa Portugal V4

Outil web Vercel-ready pour repertorier des entreprises au Portugal liees a:

- biomassa
- producao de pellets
- pellets de madeira
- fabrica de pellets
- briquetes de madeira
- biocombustiveis solidos
- lenha industrial

## Lancer en local

Avec Vercel CLI:

```bash
cd /Users/edmilsonribeirogarcia/Documents/Codex/2026-06-03/files-mentioned-by-the-user-eg/outputs/eg_biomassa_portugal_v4
vercel dev
```

Il faut definir la variable:

```bash
GOOGLE_PLACES_API_KEY=ta_cle_google
```

## Deployer sur Vercel

1. Cree un nouveau projet Vercel.
2. Importe ce dossier.
3. Dans **Settings > Environment Variables**, ajoute:

```text
GOOGLE_PLACES_API_KEY=ta_cle_google
```

4. Deploy.

## Utilisation

- Mets les mots-cles en portugais.
- Mets les regions du Portugal.
- Choisis l'objectif et la profondeur.
- Clique **Pesquisar empresas**.
- Clique **Exportar CSV** pour obtenir le fichier.

## Notes

- La cle Google reste cote serveur via `/api/search.js`.
- L'export CSV se fait dans le navigateur.
- L'outil ne garantit pas 100% des entreprises du Portugal, car il depend de Google Places et des mots-cles.
- Pour couvrir mieux le pays, augmente progressivement les regions et les mots-cles.
