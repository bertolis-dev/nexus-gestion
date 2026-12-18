/**
 * Écran « Échéancier » (#/echeancier) : liste des échéances fiscales et sociales des 12 prochains mois
 * (filtres par statut et organisme, saisie « déclarée » / « payée », note, lien officiel), calendrier
 * mensuel et écran « Règles » (#/echeancier/regles, lecture seule). Calcul : core/obligations.
 */

import { REGLES } from '../../core/obligations/regles.js?v=6eebe11';
import { FORMES, profilFiscal, regleConcerne } from '../../core/obligations/moteur.js?v=6eebe11';
import { STATUTS, aProvisionner } from '../../core/obligations/planning.js?v=6eebe11';
import { field, html, opt } from '../html.js?v=6eebe11';
import { eur, frDate, today, ui, ws } from '../state.js?v=6eebe11';
import { badge, viewHeader } from '../ui/common.js?v=6eebe11';
import { domId, peutModifier, planningCourant } from '../actions/echeancier.js?v=6eebe11';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = [
  ['lun.', 'lundi'],
  ['mar.', 'mardi'],
  ['mer.', 'mercredi'],
  ['jeu.', 'jeudi'],
  ['ven.', 'vendredi'],
  ['sam.', 'samedi'],
  ['dim.', 'dimanche'],
];

/** Classe et texte du statut affiché : la couleur n'est jamais la seule information. */
export function etat(e) {
  if (e.statut === 'payee') return { classe: 'ech-payee', texte: 'Payée', kind: 'success' };
  if (e.statut === 'declaree') return { classe: 'ech-declaree', texte: 'Déclarée', kind: 'primary' };
  if (e.statut === 'en-retard') {
    const n = -e.joursRestants;
    return { classe: 'ech-retard', texte: `En retard de ${n} jour${n > 1 ? 's' : ''}`, kind: 'danger' };
  }
  if (e.joursRestants === 0) return { classe: 'ech-proche', texte: 'Aujourd’hui', kind: 'warning' };
  if (e.joursRestants < 15) return { classe: 'ech-proche', texte: `Dans ${e.joursRestants} jour${e.joursRestants > 1 ? 's' : ''}`, kind: 'warning' };
  return { classe: 'ech-avenir', texte: `À venir (dans ${e.joursRestants} jours)`, kind: 'muted' };
}

/** Montant estimé ou payé, en clair. */
export function montantTexte(e) {
  if (e.statut === 'payee' && Number.isSafeInteger(e.montantPaye)) return `${eur(e.montantPaye)} payés`;
  if (e.montantEstime === 0 && e.estimationTexte) return e.estimationTexte;
  if (e.montantEstime) return eur(e.montantEstime);
  return '—';
}

const filtres = () => ({ statut: '', organisme: '', ...(ui.echeancierFiltres || {}) });

export function viewEcheancier(arg) {
  const onglet = arg === 'regles' ? 'regles' : ui.echeancierOnglet === 'calendrier' ? 'calendrier' : 'liste';
  const liste = planningCourant();
  const retard = liste.filter((e) => e.statut === 'en-retard').length;
  const avenir = liste.filter((e) => e.statut === 'a-venir').length;
  const tab = (k, l) => html`<button type="button" class="tab ${k === onglet ? 'active' : ''}" data-action="echeancier-tab" data-tab="${k}">${l}</button>`;
  return html`${viewHeader(
      'Échéancier',
      'Vos déclarations et paiements fiscaux et sociaux des 12 prochains mois, avec leur date limite et leur montant estimé.',
      html`<button type="button" class="btn btn-secondary btn-sm" data-action="fiscal-ics">Exporter vers mon agenda (.ics)</button>`,
    )}
    <div class="kpi-grid ech-resume">
      <div class="kpi-card">
        <div class="kpi-value">${String(avenir)}</div>
        <div class="kpi-label">Échéances à venir</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-value">${String(retard)}</div>
        <div class="kpi-label">En retard</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-value">${eur(aProvisionner(liste))}</div>
        <div class="kpi-label">Montant à provisionner</div>
      </div>
    </div>
    <div class="tabs" style="margin-bottom:14px">${tab('liste', 'Liste')}${tab('calendrier', 'Calendrier')}${tab('regles', 'Règles')}</div>
    ${onglet === 'regles' ? reglesEcran() : onglet === 'calendrier' ? calendrier(liste) : listeEcran(liste)}
    <p class="form-hint">
      Dates calculées par Nexus Gestion d’après votre <a href="#/parametres/fiscal">profil fiscal</a>, reportées au jour ouvré suivant si elles tombent un
      samedi, un dimanche ou un jour férié. Toutes les règles sont à vérifier : en cas de doute, votre expert-comptable ou le site officiel confirme.
    </p>`;
}

// ------------------------------------------------------------------ liste

function listeEcran(liste) {
  const f = filtres();
  const organismes = [...new Set(liste.map((e) => e.organisme))].sort();
  const vues = liste.filter((e) => (!f.statut || e.statut === f.statut) && (!f.organisme || e.organisme === f.organisme));
  return html`<div class="card ech-filtres">
      <div class="form-grid">
        ${field(
          'Statut',
          html`<select class="input" data-echeancier-filtre="statut">
            ${opt('', 'Tous les statuts', !f.statut)}${Object.entries(STATUTS).map(([k, l]) => opt(k, l, f.statut === k))}
          </select>`,
        )}
        ${field(
          'Organisme',
          html`<select class="input" data-echeancier-filtre="organisme">
            ${opt('', 'Tous les organismes', !f.organisme)}${organismes.map((o) => opt(o, o, f.organisme === o))}
          </select>`,
        )}
      </div>
      ${peutModifier() ? '' : html`<p class="text-muted" style="margin:8px 0 0">Les statuts sont saisis par le dirigeant de l’entreprise.</p>`}
    </div>
    <div class="card table-card">
      <h2 class="visually-hidden">Échéances</h2>
      ${
        vues.length
          ? html`<div class="table-scroll">
              <table class="table cards-mobile ech-table">
                <thead>
                  <tr>
                    <th>Date limite</th>
                    <th>Échéance</th>
                    <th class="num">Montant</th>
                    <th>Statut</th>
                    <th><span class="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  ${vues.map(ligne)}
                </tbody>
              </table>
            </div>`
          : html`<p class="text-muted" style="padding:16px">Aucune échéance ne correspond à ces filtres.</p>`
      }
    </div>`;
}

function ligne(e) {
  const s = etat(e);
  const edition = ui.echeancierEdition?.cle === e.cle ? ui.echeancierEdition : null;
  const reportee = e.date !== e.dateBrute ? html`<span class="text-muted ech-report">reportée du ${frDate(e.dateBrute)}</span>` : '';
  return html`<tr class="ech-ligne ${s.classe}" id="${domId(e.cle)}">
      <td data-label="Date limite"><strong>${frDate(e.date)}</strong>${reportee}</td>
      <td data-label="Échéance" class="cards-full">
        <strong>${e.titre}</strong>
        <span class="text-muted ech-meta">${e.organisme}</span>
        ${e.note ? html`<span class="ech-note">Note : ${e.note}</span>` : ''}
      </td>
      <td class="num" data-label="${e.statut === 'payee' ? 'Montant payé' : 'Montant estimé'}">${montantTexte(e)}</td>
      <td data-label="Statut">${badge(s.texte, s.kind)}</td>
      <td class="cards-action ech-actions">${actions(e)}</td>
    </tr>
    ${edition ? formulaire(e, edition) : ''}`;
}

function actions(e) {
  const lien = html`<a class="btn btn-secondary btn-sm" href="${e.regle.lien}" target="_blank" rel="noopener noreferrer"
    >Site officiel<span class="visually-hidden"> pour ${e.titre} (nouvelle fenêtre)</span></a
  >`;
  if (!peutModifier()) return lien;
  const pour = html`<span class="visually-hidden"> : ${e.titre}</span>`;
  const btn = (action, label) =>
    html`<button type="button" class="btn btn-secondary btn-sm" data-action="${action}" data-id="${e.cle}">${label}${pour}</button>`;
  const regle = e.statut === 'payee' || (e.statut === 'declaree' && !e.regle.paiement);
  return html`<div class="ech-boutons">
    ${e.statut !== 'declaree' && e.statut !== 'payee' && !e.regle.information ? btn('echeancier-declaree', 'Marquer comme déclarée') : ''}
    ${e.regle.paiement && e.statut !== 'payee' ? btn('echeancier-payer', 'Marquer comme payée') : ''}
    ${btn('echeancier-note', e.note ? 'Modifier la note' : 'Note')} ${regle || e.saisie?.statut ? btn('echeancier-reinitialiser', 'Annuler le statut') : ''}
    ${lien}
  </div>`;
}

function formulaire(e, edition) {
  const payer = edition.mode === 'payee';
  const montant = Number.isSafeInteger(e.montantPaye) ? e.montantPaye : e.montantEstime || 0;
  return html`<tr class="ech-edition">
    <td colspan="5" class="cards-full">
      <form data-form="echeance" data-id="${e.cle}" data-mode="${edition.mode}" class="ech-form" aria-label="${payer ? 'Paiement' : 'Note'} : ${e.titre}">
        <div class="form-grid">
          ${
            payer
              ? html`${field(
                  'Montant payé (€)',
                  html`<input class="input" id="ech-montant" name="montant" inputmode="decimal" value="${(montant / 100).toFixed(2).replace('.', ',')}" />`,
                )}
                ${field('Date du paiement', html`<input class="input" id="ech-date" name="date" type="date" value="${e.datePaiement || today()}" />`)}`
              : ''
          }
          ${field('Note', html`<textarea class="input" id="ech-note" name="note" rows="2" maxlength="500">${e.note}</textarea>`)}
        </div>
        <div class="ech-boutons">
          <button type="submit" class="btn btn-primary btn-sm">${payer ? 'Enregistrer le paiement' : 'Enregistrer la note'}</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="echeancier-annuler-edition">Annuler</button>
        </div>
        <p class="form-hint">Règle : ${e.regle.source}</p>
      </form>
    </td>
  </tr>`;
}

// ------------------------------------------------------------------ calendrier mensuel

/** Mois affiché « AAAA-MM » : choisi par les flèches, sinon le mois en cours. */
export const moisAffiche = () => ui.echeancierMois || today().slice(0, 7);

function calendrier(liste) {
  const mois = moisAffiche();
  const [y, m] = mois.split('-').map(Number);
  const nbJours = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const decalage = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // lundi = 0
  const duMois = liste.filter((e) => e.date.startsWith(mois));
  const cellules = [...Array(decalage).fill(null), ...Array.from({ length: nbJours }, (_, i) => i + 1)];
  while (cellules.length % 7) cellules.push(null);
  const semaines = Array.from({ length: cellules.length / 7 }, (_, i) => cellules.slice(i * 7, i * 7 + 7));
  const jourIso = (d) => `${mois}-${String(d).padStart(2, '0')}`;
  const puce = (e) => {
    const s = etat(e);
    return html`<li>
      <button type="button" class="ech-puce ${s.classe}" data-action="echeancier-voir" data-id="${e.cle}">
        <span>${e.titre}</span> <span class="ech-puce-statut">${s.texte}</span>
      </button>
    </li>`;
  };
  const titre = `${MOIS[m - 1]} ${y}`;
  return html`<section class="card ech-calendrier" aria-labelledby="ech-mois-titre">
    <div class="ech-cal-nav">
      <button type="button" class="btn btn-secondary btn-sm" data-action="echeancier-mois" data-value="-1">
        <span aria-hidden="true">← </span>Mois précédent
      </button>
      <h2 id="ech-mois-titre" aria-live="polite">${titre[0].toUpperCase()}${titre.slice(1)}</h2>
      <button type="button" class="btn btn-secondary btn-sm" data-action="echeancier-mois" data-value="1">
        Mois suivant<span aria-hidden="true"> →</span>
      </button>
    </div>
    <p class="text-muted ech-cal-aide">
      ${duMois.length ? `${duMois.length} échéance${duMois.length > 1 ? 's' : ''} ce mois-ci.` : 'Aucune échéance ce mois-ci.'} Flèches gauche et droite du
      clavier : mois précédent ou suivant.
    </p>
    <table class="ech-grille">
      <caption class="visually-hidden">
        Échéances de ${titre}
      </caption>
      <thead>
        <tr>
          ${JOURS.map(([court, long]) => html`<th scope="col"><abbr title="${long}">${court}</abbr></th>`)}
        </tr>
      </thead>
      <tbody>
        ${semaines.map(
          (s) =>
            html`<tr>
              ${s.map((d) => {
                if (!d) return html`<td class="ech-vide"></td>`;
                const items = duMois.filter((e) => e.date === jourIso(d));
                return html`<td class="${jourIso(d) === today() ? 'ech-aujourdhui' : ''}">
                  <span class="ech-jour">${String(d)}${jourIso(d) === today() ? html`<span class="visually-hidden"> (aujourd’hui)</span>` : ''}</span>
                  ${
                    items.length
                      ? html`<ul class="ech-puces">
                          ${items.map(puce)}
                        </ul>`
                      : ''
                  }
                </td>`;
              })}
            </tr>`,
        )}
      </tbody>
    </table>
    <ul class="ech-agenda" aria-label="Échéances de ${titre}, jour par jour">
      ${
        duMois.length
          ? duMois.map(
              (e) =>
                html`<li>
                  <strong>${frDate(e.date)}</strong>
                  <ul class="ech-puces">
                    ${puce(e)}
                  </ul>
                </li>`,
            )
          : html`<li class="text-muted">Aucune échéance ce mois-ci.</li>`
      }
    </ul>
  </section>`;
}

// ------------------------------------------------------------------ règles (lecture seule)

/** Libellé d'une règle sans ses variables (« Déclaration CA », « Acompte d’impôt sur les sociétés »). */
const nomRegle = (r) =>
  r.libelle
    .replace(/ en \{annee\}/, '')
    .replace(/\s*\(\{n\}\/\{total\}\)/, '')
    .replace(/\s*—?\s*\{\w+\}/g, '')
    .trim();

function reglesEcran() {
  const profil = profilFiscal(ws.company);
  return html`<div class="card table-card">
    <h2 style="padding:16px 16px 0">Règles de calcul des échéances</h2>
    <p class="text-muted" style="padding:0 16px">
      Profil retenu : ${FORMES[profil.forme]}. Chaque échéance vient d’une de ces règles ; toutes sont <strong>à vérifier</strong> par l’expert-comptable avant
      de s’y fier. Pour en ajouter une : core/obligations/regles.js.
    </p>
    <div class="table-scroll">
      <table class="table cards-mobile">
        <thead>
          <tr>
            <th>Règle</th>
            <th>Organisme</th>
            <th>Votre entreprise</th>
            <th>Source</th>
            <th>Dernière vérification</th>
            <th>Lien officiel</th>
          </tr>
        </thead>
        <tbody>
          ${REGLES.map(
            (r) =>
              html`<tr>
                <td data-label="Règle" class="cards-full"><strong>${nomRegle(r)}</strong> ${r.aVerifier ? badge('À vérifier', 'warning') : ''}</td>
                <td data-label="Organisme">${r.organisme}</td>
                <td data-label="Votre entreprise">${regleConcerne(r, profil) ? 'Concernée' : 'Non concernée'}</td>
                <td data-label="Source" class="cards-full">${r.source}</td>
                <td data-label="Dernière vérification">${r.derniereVerification ? frDate(r.derniereVerification) : 'Jamais vérifiée'}</td>
                <td data-label="Lien officiel">
                  <a href="${r.lien}" target="_blank" rel="noopener noreferrer"
                    >${r.lien.replace(/^https:\/\//, '')}<span class="visually-hidden"> (nouvelle fenêtre)</span></a
                  >
                </td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
  </div>`;
}
