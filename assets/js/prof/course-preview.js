import { mountCourseGraphs } from '../cours/course-graph.js';
import { openCoursePaperTab } from '../cours/course-paper-tab.js';

const publicCourses = new Map();
const maximumCourses = 6;
const freshness = 5 * 60 * 1000;

export async function loadCoursePreview(root, lesson, signal, isCurrent) {
    if (!lesson.url?.startsWith('/') || lesson.url.startsWith('//') || /[\\\s]/.test(lesson.url)) throw new Error('invalid_url');
    const key = lesson.url + '|' + (lesson.version || '');
    let entry = publicCourses.get(key);
    if (!entry || Date.now() - entry.time >= freshness) {
        const response = await fetch(lesson.url, { credentials: 'same-origin', cache: 'no-cache', signal });
        if (!response.ok) throw new Error('course_unavailable');
        entry = { html: await response.text(), time: Date.now() };
    }
    const html = entry.html;
    if (!isCurrent()) return false;
    const course = new DOMParser().parseFromString(html, 'text/html');
    const identity = course.getElementById('course-work')?.dataset;
    if (!identity || !['etablissement', 'matiere', 'classe', 'seance'].every(key => identity[key] === lesson[key])) throw new Error('course_mismatch');
    const sections = course.querySelectorAll('.cours-intro, .cours-activites, .cours-synthese');
    if (!sections.length) throw new Error('course_unavailable');
    const paperSource = course.getElementById('course-paper-version');
    // Uniquement le HTML public original : jamais les notes privées ni les réponses.
    publicCourses.delete(key); publicCourses.set(key, entry);
    if (publicCourses.size > maximumCourses) publicCourses.delete(publicCourses.keys().next().value);
    const columns = document.createElement('div'); columns.className = 'course-columns';
    const navigation = document.createElement('aside'); navigation.className = 'course-navigation';
    const heading = document.createElement('h2'); heading.textContent = 'Étapes de la séance';
    const nav = document.createElement('nav'); nav.setAttribute('aria-label', 'Étapes du cours professeur');
    const list = document.createElement('ol'); nav.append(list); navigation.append(heading, nav);
    list.id = 'course-step-list';
    const reading = document.createElement('div'); reading.className = 'course-reading';
    for (const node of sections) {
        const copy = document.importNode(node, true);
        if (!String(copy.className || '').split(/\s+/).includes('cours-synthese')) { reading.append(copy); continue; }
        // Comme pour l'élève : le bilan est la dernière carte du parcours.
        const final = document.createElement('section');
        final.className = 'course-final-step'; final.id = 'course-final'; final.setAttribute('data-course-step', '');
        final.setAttribute('aria-label', 'Fin de la séance'); final.append(copy); reading.append(final);
    }
    for (const section of reading.querySelectorAll('#course-intro, .cours-activite, #course-final')) {
        const li = document.createElement('li'), link = document.createElement('a');
        link.href = '#' + encodeURIComponent(section.id);
        link.textContent = section.id === 'course-final' ? 'Faire le point' : section.querySelector('h1, h2')?.textContent || 'Étape';
        li.append(link); list.append(li);
    }
    columns.append(navigation, reading);
    const content = [columns];
    if (paperSource) {
        const actions = document.createElement('div');
        actions.className = 'teacher-course-paper-actions';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.textContent = 'Version papier';
        const paper = document.importNode(paperSource, true);
        paper.hidden = true;
        toggle.addEventListener('click', () => {
            if (!openCoursePaperTab(paper)) {
                const status = root.querySelector('[role="status"]');
                if (status) status.textContent = 'Le nouvel onglet a été bloqué. Autorise les fenêtres surgissantes pour ouvrir la fiche.';
            }
        });
        // Source cachée gardée dans la page : le corrigé papier du professeur la recopie.
        paper.setAttribute('data-paper-source', '');
        actions.append(toggle, paper);
        content.unshift(actions);
    }
    root.replaceChildren(...content);
    root.querySelectorAll('[data-answer-id]').forEach(field => { field.disabled = true; field.value = ''; });
    mountCourseGraphs(root);
    return true;
}

// Sujet d'évaluation réservé au professeur : absent de la page publique, il arrive avec les notes privées (sujet_papier).
// Même présentation que _includes/cours/cours-version-papier.html. Texte inséré comme du texte, figures en images inertes.
// Tout porte data-teacher-private : effacé avec les autres notes privées.
export function addPrivatePaper(preview, content) {
    const paper = content?.sujet_papier;
    if (!paper || !Array.isArray(paper.sections) || preview.querySelector('[data-paper-source]')) return false;
    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = String(text);
        return node;
    };
    const list = value => (Array.isArray(value) ? value : []);
    const image = (className, svg, alt) => {
        const node = el('img', className);
        if (typeof svg === 'string' && svg.startsWith('<svg ')) node.setAttribute('src', 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
        node.setAttribute('alt', String(alt ?? ''));
        return node;
    };
    const table = (columns, rows) => {
        const wrapper = el('div', 'cours-table-wrapper'), node = el('table', 'cours-table'), head = el('thead'), top = el('tr'), body = el('tbody');
        for (const column of list(columns)) { const cell = el('th', '', column); cell.setAttribute('scope', 'col'); top.append(cell); }
        for (const row of list(rows)) { const line = el('tr'); for (const value of list(row)) line.append(el('td', '', value)); body.append(line); }
        head.append(top); node.append(head, body); wrapper.append(node); return wrapper;
    };
    const answerLines = (count, height, label) => {
        const box = el('span', 'course-paper-answer-lines'); box.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < count; i += 1) {
            const line = el('span');
            if (height) line.setAttribute('style', 'height: ' + height);
            if (label && i === 0) line.append(el('small', '', label));
            box.append(line);
        }
        return box;
    };
    const block = item => {
        if (item?.type === 'titre') return el('h4', '', item.texte);
        if (item?.type === 'paragraphe') return el('p', '', item.texte);
        if (item?.type === 'tableau') return table(item.colonnes, item.lignes);
        if (item?.type === 'code') { const pre = el('pre', 'cours-code'); pre.append(el('code', '', item.texte)); return pre; }
        if (item?.type === 'image') { const figure = el('figure', 'cours-document'); figure.append(image('', item.svg, item.alternative)); return figure; }
        if (item?.type === 'liste' || item?.type === 'etapes') { const node = el(item.type === 'liste' ? 'ul' : 'ol'); for (const text of list(item.elements)) node.append(el('li', '', text)); return node; }
        throw new Error('paper_block_unknown');
    };
    const question = item => {
        if (typeof item === 'string') { const li = el('li'); li.append(el('span', '', item), answerLines(2)); return li; }
        if (item.texte) {
            const li = el('li', 'course-paper-calcul'); li.append(el('span', '', item.texte));
            if (item.lignes === 4) li.append(answerLines(4, '8mm', 'Calcul :'));
            else li.append(el('span', 'course-paper-zone-label', 'Calcul :'), answerLines(2));
            const result = el('span', 'course-paper-resultat', 'Résultat : '); result.append(el('span', 'course-paper-resultat-case'));
            if (item.unite) result.append(document.createTextNode(' ' + item.unite));
            li.append(result); return li;
        }
        if (item.svg) { const li = el('li', 'course-paper-trace'); li.append(el('span', '', item.enonce), image('course-paper-figure', item.svg, item.alternative)); return li; }
        const li = el('li', item.compact ? '' : 'course-paper-tableau'); li.append(el('span', '', item.enonce), table(item.colonnes, item.lignes)); return li;
    };
    const source = el('section', 'course-paper-version'); source.id = 'course-paper-version'; source.hidden = true; source.setAttribute('data-paper-source', '');
    const sheet = el('article', 'course-paper-sheet'), header = el('header'), title = el('h2');
    title.append(el('span', 'course-paper-number', paper.numero), document.createTextNode(' — ' + String(paper.titre ?? '')));
    header.append(el('p', 'course-paper-class', String(paper.matiere ?? '') + ' — ' + String(paper.classe ?? '')), el('p', 'course-paper-kicker', paper.surtitre), title, el('p', '', paper.introduction));
    sheet.append(header);
    for (const part of paper.sections) {
        const section = el('section', 'course-paper-section');
        if (part.nouvelle_feuille) section.setAttribute('style', 'break-before: page');
        section.append(el('h3', '', part.titre), ...list(part.blocs).map(block));
        if (list(part.questions).length) { const questions = el('ol', 'course-paper-questions'); questions.append(...part.questions.map(question)); section.append(questions); }
        sheet.append(section);
    }
    source.append(sheet);
    const actions = el('div', 'teacher-course-paper-actions'), button = el('button', '', 'Sujet à imprimer');
    actions.setAttribute('data-teacher-private', ''); button.type = 'button';
    button.addEventListener('click', () => {
        if (!openCoursePaperTab(source)) {
            const status = preview.parentElement?.querySelector('[role="status"]');
            if (status) status.textContent = 'Le nouvel onglet a été bloqué. Autorise les fenêtres surgissantes pour ouvrir le sujet.';
        }
    });
    actions.append(button, source); preview.prepend(actions);
    return true;
}

// Corrigé de la version papier (maths) : même fiche que celle des élèves, réponses à la place des lignes.
// Réponses reprises dans l'ordre des questions ; si le nombre ne correspond pas, aucun bouton.
// Le bouton porte data-teacher-private : il disparaît avec les autres notes privées.
export function addPaperCorrection(preview, content) {
    const fiche = content?.corrige_version_papier?.fiche;
    const actions = preview.querySelector('.teacher-course-paper-actions');
    const source = actions?.querySelector('[data-paper-source]');
    if (!Array.isArray(fiche) || !source) return false;
    const answers = fiche.flatMap(part => Array.isArray(part?.reponses) ? part.reponses.map(item => ({
        texte: String(item?.reponse ?? ''),
        cellules: Array.isArray(item?.cellules) ? item.cellules.map(String) : null,
        figure: typeof item?.figure === 'string' && item.figure.startsWith('<svg ') ? item.figure : null,
    })) : []);
    if (!answers.length || answers.length !== source.querySelectorAll('.course-paper-questions > li').length) return false;
    const lines = value => (Array.isArray(value) ? value : value == null ? [] : [value]).map(String);
    const examples = (Array.isArray(content.accompagnement) ? content.accompagnement : [])
        .filter(note => note && 'exemple_au_tableau' in note)
        .map(note => ({ tableau: lines(note.exemple_au_tableau), tete: lines(note.exemple_de_tete) }));
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Version papier — corrigé professeur';
    button.setAttribute('data-teacher-private', '');
    button.addEventListener('click', () => {
        const copy = source.cloneNode(true);
        copy.removeAttribute('data-paper-source');
        copy.querySelectorAll('.course-paper-questions > li').forEach((item, index) => {
            item.querySelectorAll('.course-paper-answer-lines, .course-paper-zone-label, .course-paper-resultat').forEach(node => node.remove());
            // Tracé : la figure complétée remplace le repère vierge (image inerte : aucun script ne peut s'y exécuter).
            const drawing = item.querySelector('.course-paper-figure');
            if (drawing && answers[index].figure) {
                drawing.setAttribute('src', 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(answers[index].figure));
                drawing.setAttribute('alt', 'Tracé corrigé');
            }
            // Tableau à compléter : chaque réponse va dans sa case vide, dans l'ordre de lecture.
            const empty = [...item.querySelectorAll('.cours-table tbody td')].filter(cell => !cell.textContent.trim());
            const cells = answers[index].cellules;
            if (cells && empty.length && cells.length === empty.length) {
                empty.forEach((cell, position) => { cell.textContent = cells[position]; cell.classList.add('course-paper-corrige-case'); });
                return;
            }
            const answer = document.createElement('span');
            answer.className = 'course-paper-corrige';
            answer.textContent = answers[index].texte;
            item.append(answer);
        });
        // « Exemple fait ensemble en classe » : la zone vide reçoit l'exemple corrigé de la partie.
        const zones = [...copy.querySelectorAll('h4')].filter(title => title.textContent.trim() === 'Exemple fait ensemble en classe')
            .map(title => title.nextElementSibling).filter(zone => zone?.classList.contains('cours-zone'));
        if (examples.length && zones.length === examples.length) zones.forEach((zone, index) => {
            const box = document.createElement('div');
            box.className = 'course-paper-corrige course-paper-corrige-exemple';
            for (const line of examples[index].tableau) { const p = document.createElement('p'); p.textContent = line; box.append(p); }
            if (examples[index].tete.length) {
                const p = document.createElement('p'); p.className = 'course-paper-corrige-tete';
                p.textContent = 'De tête : ' + examples[index].tete.join(' ');
                box.append(p);
            }
            zone.replaceWith(box);
        });
        const header = copy.querySelector('.course-paper-sheet > header');
        const banner = document.createElement('p');
        banner.className = 'course-paper-corrige-banner';
        banner.textContent = 'Corrigé professeur — ne pas distribuer';
        header?.prepend(banner);
        header?.querySelector('h2')?.prepend('Corrigé — ');
        if (!openCoursePaperTab(copy)) {
            const status = preview.parentElement?.querySelector('[role="status"]');
            if (status) status.textContent = 'Le nouvel onglet a été bloqué. Autorise les fenêtres surgissantes pour ouvrir le corrigé.';
        }
    });
    actions.append(button);
    return true;
}
