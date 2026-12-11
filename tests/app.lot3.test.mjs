// Préfactures, liste fournisseur remplacée, prix fournisseur dans la commande, import du catalogue BG-MARKET.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).pop();
const src = readFileSync(new URL('./app.catalogue.test.mjs', import.meta.url), 'utf8');
const extractFn = new Function('app', 'assert', src.slice(src.indexOf('function extractFn'), src.indexOf('const vars')) + ';return extractFn;')(app, assert);
const vars = /var CF_BRANDS=\[[^\]]*\];/.exec(app)[0] + /var CF_MARQUES=[\s\S]*?var CF_ETAT_LIB=[^;]*;/.exec(app)[0];
const ctx = vm.createContext({});
vm.runInContext(vars + ['cfNorm', 'cfKey', 'cfTokens', 'cfLow', 'cfEtat', 'cfSansEtat', 'cfItemKey', 'cfSet', 'cfWeak', 'cfOffresPour', 'cfARetirer', 'prePaiements', 'bgCatLire'].map(extractFn).join('\n'), ctx);
const fn = (n) => (...a) => JSON.parse(JSON.stringify(vm.runInContext(n, ctx)(...a)));

describe('préfactures', () => {
  it('acompte puis versements, dans l\'ordre', () => {
    const l = fn('prePaiements')({ acompte: 50000, date: '01/12/2026', versements: [{ montant: 30000, date: '05/12/2026' }] });
    assert.deepEqual(l.map((x) => x.montant), [50000, 30000]);
  });
  it('sans acompte : seulement les versements', () => {
    assert.equal(fn('prePaiements')({ versements: [{ montant: 10000 }] }).length, 1);
  });
  it('la facture n\'est proposée qu\'une fois tout payé', () => {
    assert.match(app, /var acts=\(c\.rest<=0\?/);
    assert.match(app, /if\(rest>0\)\{showToast\('La facture se fait quand le client a tout payé/);
  });
});

describe('remplacer toute la liste', () => {
  it('retire seulement les anciens absents', () => {
    assert.deepEqual(fn('cfARetirer')([{ id: 'a' }, { id: 'b' }, { id: 'c' }], { b: 1 }), ['a', 'c']);
  });
});

describe('prix fournisseur dans la commande', () => {
  const E = [
    { nom: 'Google Pixel 7 128 Go 8 Go RAM', etat: '', prixAchat: 170000, fournisseurId: 'K', fournisseurNom: 'Karim' },
    { nom: 'Google Pixel 7 128 Go 8 Go RAM', etat: '', prixAchat: 165000, fournisseurId: 'S', fournisseurNom: 'Souleymane' },
    { nom: 'Huawei P30 Lite 128 Go 6 Go RAM quasi neuf', etat: 'quasi neuf', prixAchat: 40000, fournisseurId: 'D', fournisseurNom: 'Diakité' },
    { nom: 'Huawei P30 Lite 128 Go 6 Go RAM', etat: 'scelle', prixAchat: 70000, fournisseurId: 'M', fournisseurNom: "M'Badjan" },
  ];
  it('du moins cher au plus cher, « RAM » ignoré', () => {
    const o = fn('cfOffresPour')(E, { marque: 'Google', modele: 'Pixel 7', stockage: '128 Go', ram: '8 Go' });
    assert.deepEqual(o.map((x) => x.prix), [165000, 170000]);
  });
  it('neuf et quasi-neuf ne se mélangent pas', () => {
    assert.deepEqual(fn('cfOffresPour')(E, { marque: 'Huawei', modele: 'P30 Lite', stockage: '128 Go', ram: '6 Go' }).map((x) => x.fid), ['M']);
    assert.deepEqual(fn('cfOffresPour')(E, { marque: 'Huawei', modele: 'P30 Lite quasi-neuf', stockage: '128 Go', ram: '6 Go' }).map((x) => x.fid), ['D']);
  });
});

describe('import du catalogue BG-MARKET', () => {
  it('lit le fichier, marque les quasi-neufs, écarte les lignes sans prix', () => {
    const l = fn('bgCatLire')(JSON.stringify({ telephones: [
      { marque: 'Google', modele: 'Pixel 7', stockage: '128 Go', ram: '8 Go', etat: 'neuf', prixVente: 195000, prixAchat: 165000 },
      { marque: 'Honor', modele: 'Honor 6', etat: 'quasi-neuf', prixVente: 21000, prixAchat: 6000 },
      { marque: 'X', modele: 'Sans prix', prixVente: 0 },
    ] }));
    assert.equal(l.length, 2);
    assert.equal(l[1].modele, 'Honor 6 quasi-neuf');
  });
  it('refuse un fichier sans téléphones', () => {
    assert.throws(() => vm.runInContext('bgCatLire', ctx)('{"autre":1}'));
  });
  it('stock de départ : 5', () => { assert.match(app, /var BGCAT_STOCK=5;/); });
});
