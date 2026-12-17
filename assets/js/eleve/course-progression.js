export function nextLessons(progressions, profile, lessons) {
    const seen = new Set();
    return progressions.filter(row => row.etablissement === profile.etablissement && row.classe === profile.classe).map(row => {
        if (seen.has(row.matiere) || !Array.isArray(row.seances) || new Set(row.seances.map(item => item.id)).size !== row.seances.length) throw new Error('invalid_progression');
        seen.add(row.matiere);
        const sequence = row.seances.map(item => ({ ...item, lesson: lessons.find(lesson => lesson.etablissement === row.etablissement &&
            lesson.matiere === row.matiere && lesson.classe === row.classe && lesson.seance === item.id) }));
        const classroomIndex = sequence.findIndex(item => item.id === row.derniere_seance_en_classe);
        // Séances « cours à lire » : rien à remettre sur le site, elles ne bloquent donc pas le parcours.
        const next = sequence.slice(classroomIndex + 1).find(item => !['finished', 'reading'].includes(item.lesson?.state));
        const reading = sequence.some(item => item.lesson?.state === 'reading');
        return { matiere: row.matiere, next: next || null, reading, completed: sequence.filter(item => item.lesson?.state === 'finished').length, total: sequence.length };
    });
}
