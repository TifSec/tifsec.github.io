import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse as load } from 'yaml';
const racine = new URL('../', import.meta.url);
const lire = chemin => readFileSync(new URL(chemin, racine), 'utf8');
const ids = ['2de', '1re'].flatMap(classe => readdirSync(new URL('_data/cours/maths/' + classe + '/', racine)).filter(nom => nom.endsWith('.yml')).map(nom => classe + '/' + nom.slice(0, -4)));
test('maths 2de et Bac Pro 1 : le site porte le cours sans question, la fiche papier garde les exercices', () => {
    for (const id of ids) {
        const cours = load(lire('_data/cours/maths/' + id + '.yml'));
        assert.equal(cours.cours_seul, true, id);
        assert.ok(cours.activites.every(activite => !activite.questions && !activite.consigne), id);
        assert.ok(cours.activites.every(activite => ['exemple', 'astuce', 'attention'].every(style => activite.contenu.some(bloc => bloc.style === style))), id);
        if (cours.sujet_reserve) assert.equal(cours.version_papier, undefined, id + ' : sujet d’évaluation publié'); else assert.ok(cours.version_papier, id);
        assert.equal(Boolean(cours.sujet_reserve), /Évaluation/.test(cours.titre), id);
    }
});
test('maths 2de et Bac Pro 1 : page rendue sans zone de réponse ni copie à remettre', () => {
    for (const id of ids) {
        const html = lire('_site/cours/maths/' + id.toLowerCase() + '/index.html');
        assert.doesNotMatch(html, /data-answer-id|course-work\.js|course-progress\.js|id="course-submit"/, id);
        assert.match(html, /Sommaire du cours/, id); if (load(lire('_data/cours/maths/' + id + '.yml')).sujet_reserve) assert.doesNotMatch(html, /course-paper-toggle|course-paper-sheet|Calculatrice interdite/, id); else assert.match(html, /id="course-paper-toggle"/, id); assert.match(html, /cours-encadre-exemple/, id);
    }
});
test('vue professeur : le sujet privé est ajouté avant son corrigé, et jamais en version élève', () => {
    const vue = lire('assets/js/prof/private-course.js');
    assert.equal((vue.match(/addPrivatePaper\(/g) || []).length, 1);
    assert.ok(vue.indexOf('addPrivatePaper(preview') > vue.indexOf("if (privateMode)"));
    assert.ok(vue.indexOf('addPrivatePaper(preview') < vue.indexOf('addPaperCorrection(preview'));
    assert.match(lire('assets/js/prof/course-preview.js'), /actions\.setAttribute\('data-teacher-private', ''\)/);
});
