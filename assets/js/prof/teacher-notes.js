const labels = {
    duree: 'Durée', continuite: 'Lien avec les séances précédentes', observations_precedentes: 'À vérifier avec la classe',
    references_officielles: 'Repères du programme', vigilance: 'Points de vigilance', deroule: 'Déroulement proposé',
    phase: 'Étape', minutes: 'Minutes', conduite: 'Conduite de la séance', eleves: 'Travail des élèves',
    objectif: 'Objectif', demarche: 'Démarche à accompagner', relances: 'Questions à poser', difficultes: 'Difficultés possibles',
    aides: 'Aides graduées', approfondissement: 'Pour aller plus loin', attendu: 'Réponses possibles', explication: 'Explication',
    criteres: 'Critères de réussite', bareme_detaille: 'Répartition des points', repartition: 'Barème par case', erreurs_frequentes: 'Erreurs fréquentes', points: 'Points proposés',
    choix_attendus: 'Choix attendus', unite_attendue: 'Unité', tolerance_absolue: 'Tolérance',
    mode: 'Mode de correction', dictionnaire: 'Réponses reconnues par case', champ: 'Case', reponses_acceptees: 'Variantes acceptées', retour_pendant_travail: 'Retour pendant le travail',
    usage: 'Usage', mots_cles: 'Mots-clés repérés automatiquement (proposition de points)', critere: 'Critère', variantes: 'Mots ou débuts de mots reconnus (« démont* » = démonter, démontage…)', validation_finale: 'Validation finale', prolongements_dans_note: 'Prolongements dans la note',
    avant_de_commencer: 'Avant de commencer', prerequis: 'Prérequis', erreur_a_faire_tomber: 'L’erreur à faire tomber', fil_rouge: 'Fil rouge',
    conclusion_attendue: 'Conclusion attendue', exemple_au_tableau: 'Exemple résolu à faire au tableau (masqué pour les élèves)',
    calculs_de_tete: 'Calculs détaillés', exemple_de_tete: 'Comment calculer cet exemple de tête', corrige_mission: 'Corrigé de la mission (questions notées), avec les calculs de tête', exercices_entrainement: 'Exercices d’entraînement corrigés',
    points_attention: 'Points d’attention', entrainement: 'Exercices d’entraînement', situation: 'La situation',
    ce_que_cest: 'Ce que c’est', a_quoi_ca_sert: 'À quoi ça sert', comment_ca_marche: 'Comment ça marche'
};
const correctionFields = new Set([
    'attendu', 'explication', 'points', 'criteres', 'repartition', 'choix_attendus',
    'erreurs_frequentes', 'reponses_acceptees', 'dictionnaire', 'bareme_detaille',
    'unite_attendue', 'tolerance_absolue', 'demarche', 'mots_cles'
]);
function text(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
}
function contents(parent, value, depth = 0) {
    if (depth > 12) throw new Error('invalid_content');
    if (Array.isArray(value)) {
        const list = document.createElement('ul');
        for (const item of value) { const li = document.createElement('li'); contents(li, item, depth + 1); list.append(li); }
        parent.append(list);
    } else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
            const section = document.createElement('section');
            section.append(text('h4', labels[key] || key));
            contents(section, item, depth + 1); parent.append(section);
        }
    } else parent.append(text('p', value === null ? 'Non renseigné' : String(value)));
}
function panel(title, value, open = true) {
    const node = document.createElement('details');
    node.dataset.teacherPrivate = 'true'; node.className = 'teacher-annotation'; node.open = open;
    node.append(text('summary', title)); contents(node, value);
    return node;
}
// Valeur à afficher dans le champ élève pour une réponse vérifiable automatiquement (sinon null).
export function expectedFieldValues(note, fields) {
    const values = new Map();
    const one = fields.length === 1 ? fields[0] : null;
    if (Array.isArray(note.choix_attendus) && note.choix_attendus.length && one?.tagName === 'SELECT') values.set(one, String(note.choix_attendus[0]));
    else if (Array.isArray(note.dictionnaire)) {
        for (const cell of note.dictionnaire) {
            const field = fields.find(item => item.dataset.answerId === cell.champ);
            if (field && Array.isArray(cell.reponses_acceptees) && cell.reponses_acceptees.length) values.set(field, String(cell.reponses_acceptees[0]));
        }
    } else if (one && one.tagName === 'INPUT' && note.mode === 'deterministe' && (typeof note.attendu === 'number' || typeof note.attendu === 'string'))
        values.set(one, String(note.attendu).replace('.', ','));
    else if (one && Array.isArray(note.reponses_acceptees) && note.reponses_acceptees.length) values.set(one, String(note.reponses_acceptees[0]));
    return values;
}
function writtenAnswer(note, fields) {
    return fields.length === 1 && fields[0].tagName === 'TEXTAREA' && !(Array.isArray(note.reponses_acceptees) && note.reponses_acceptees.length);
}
export function clearTeacherNotes(preview, summary) {
    preview.querySelectorAll('[data-teacher-private]').forEach(node => node.remove());
    preview.querySelectorAll('[data-teacher-filled]').forEach(field => { field.value = ''; field.removeAttribute('data-teacher-filled'); });
    summary.replaceChildren(); summary.hidden = true;
}
// Affiche, sans HTML interprété :
// - la préparation et l'évaluation de séance en tête (repliées) ;
// - l'accompagnement (relances, aides, difficultés…) sous le titre de chaque activité (replié) ;
// - le corrigé sous la question correspondante (ouvert).
// Toutes les cibles sont vérifiées avant la moindre insertion : rien n'est affiché partiellement.
export function renderTeacherNotes(preview, summary, content, lesson) {
    clearTeacherNotes(preview, summary);
    if (content.seance !== lesson.seance || content.version_cours !== lesson.version) throw new Error('notes_mismatch');
    const staged = [];
    const id = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(value);
    const activityOf = name => {
        if (!id(name)) throw new Error('invalid_activity');
        const activity = preview.querySelector('#' + name);
        if (!activity) throw new Error('activity_missing');
        return activity;
    };
    for (const note of content.accompagnement || []) {
        const activity = activityOf(note.activite);
        const body = Object.fromEntries(Object.entries(note).filter(([key]) => key !== 'activite'));
        const guide = 'exemple_au_tableau' in body || 'corrige_mission' in body || 'calculs_de_tete' in body || 'exercices_entrainement' in body;
        staged.push([activity, panel(guide ? ('exemple_au_tableau' in body && !('corrige_mission' in body) ? 'Guide professeur — exemple à faire au tableau' : 'exemple_au_tableau' in body ? 'Guide professeur — exemple au tableau, corrigé de la mission, exercices corrigés' : 'Guide professeur — corrigé détaillé') : 'Accompagnement — professeur', body, guide), 'heading']);
    }
    for (const note of content.correction || []) {
        if (!id(note.question)) throw new Error('invalid_question');
        const question = activityOf(note.activite).querySelector('[data-question="' + note.question + '"]');
        if (!question) throw new Error('question_missing');
        const body = Object.fromEntries(Object.entries(note).filter(([key]) => correctionFields.has(key)));
        const fields = [...question.querySelectorAll('[data-answer-id]')].filter(field => field.dataset?.answerRole !== 'calcul');
        const values = expectedFieldValues(note, fields);
        const written = writtenAnswer(note, fields);
        const title = written ? 'Pistes de réponse — professeur (cliquer pour afficher)' : values.size ? 'Explication du corrigé — professeur (cliquer pour afficher)' : 'Corrigé — professeur (cliquer pour afficher)';
        staged.push([question, panel(title, body, false), 'end', values]);
    }
    const overview = [];
    if (content.preparation && Object.keys(content.preparation).length) overview.push(panel('Préparation de la séance', content.preparation, false));
    if (content.evaluation && Object.keys(content.evaluation).length) overview.push(panel('Évaluation', content.evaluation, false));
    for (const [target, annotation, place, values] of staged) {
        if (place === 'heading') target.insertBefore(annotation, target.querySelector('h2')?.nextSibling || null);
        else target.append(annotation);
        // Réponse attendue écrite directement dans le champ (QCM, nombre, cases du tableau) : lecture seule.
        for (const [field, value] of values || []) { field.value = value; field.setAttribute('data-teacher-filled', ''); }
    }
    summary.replaceChildren(...overview);
    summary.hidden = !overview.length;
}
