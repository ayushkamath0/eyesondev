import { copyFileSync, existsSync } from 'node:fs'
if (!existsSync('public/edition.json')) copyFileSync('baseline.json', 'public/edition.json')
copyFileSync('public/edition.json', 'snapshot.json')
