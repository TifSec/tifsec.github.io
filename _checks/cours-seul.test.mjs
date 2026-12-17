import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse as load } from 'yaml';
const racine = new URL('../', import.meta.url);
const lire = chemin => readFileSync(new URL(chemin, racine), 'utf8');
const ids = readdirSync(new URL('_data/cours/maths/1re/', racine)).filter(nom => nom.endsWith('.yml')).map(nom => nom.slice(0, -4));
test('maths Bac Pro 1 : le site porte le cours sans question, la fiche papier garde les exercices', () => {
    for (const id of ids) {
        const cours = load(lire('_data/cours/maths/1re/' + id + '.yml'));
        assert.equal(cours.cours_seul, true, id);
        assert.ok(cours.activites.every(activite => !activite.questions && !activite.consigne), id);
        assert.ok(cours.activites.every(activite => ['exemple', 'astuce', 'attention'].every(style => activite.contenu.some(bloc => bloc.style === style))), id);
        assert.ok(cours.version_papier, id);
    }
});
test('maths Bac Pro 1 : page rendue sans zone de réponse ni copie à remettre', () => {
    for (const id of ids) {
        const html = lire('_site/cours/maths/1re/' + id.toLowerCase() + '/index.html');
        assert.doesNotMatch(html, /data-answer-id|course-work\.js|course-progress\.js|id="course-submit"/, id);
        assert.match(html, /Sommaire du cours/, id); assert.match(html, /id="course-paper-toggle"/, id); assert.match(html, /cours-encadre-exemple/, id);
    }
});
