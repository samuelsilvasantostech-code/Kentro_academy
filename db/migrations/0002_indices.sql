-- Índices para as listas do aluno (anotações recentes, materiais em ordem). Pequenos; valem quando a base crescer.
create index if not exists notes_user_created_idx on notes (user_id, created_at desc);
drop index if exists materials_lesson_idx;
create index if not exists materials_lesson_pos_idx on materials (lesson_id, position);
