-- TRUVEXA Phase 2: Community Evidence Network. Run after 20261104000000_truvexa_core.sql.
-- Public read goes ONLY through the views / functions below (published rows, safe columns: no author_id, email, label image, flags or moderation notes).
-- The API uses the service role and enforces ownership in code; RLS + column grants protect direct client access.

-- ---------------------------------------------------------------------------------------------
-- directory
-- ---------------------------------------------------------------------------------------------
create table public.supplements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug <> 'check'),   -- 'check' is reserved (legacy /supplements/check)
  name text not null,
  aliases jsonb not null default '[]'::jsonb,
  category text,
  typical_marketed_uses jsonb not null default '[]'::jsonb,
  review_status text not null default 'none' check (review_status in ('none','ai_generated_unreviewed','human_reviewed')),
  last_evidence_review timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index supplements_name_idx on public.supplements (lower(name));
create index supplements_alive_idx on public.supplements (slug) where deleted_at is null;
create trigger supplements_updated before update on public.supplements for each row execute function public.set_updated_at();

create table public.supplement_ingredients (
  id uuid primary key default gen_random_uuid(),
  supplement_id uuid not null references public.supplements(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (supplement_id, name)
);
create index supplement_ingredients_sup_idx on public.supplement_ingredients (supplement_id);
create index supplement_ingredients_name_idx on public.supplement_ingredients (lower(name));

create table public.supplement_products (          -- product NAMES only; products are never interchangeable with the ingredient
  id uuid primary key default gen_random_uuid(),
  supplement_id uuid not null references public.supplements(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index supplement_products_sup_idx on public.supplement_products (supplement_id) where deleted_at is null;

create table public.supplement_evidence (          -- current stored evidence review (empty until a review has really run)
  id uuid primary key default gen_random_uuid(),
  supplement_id uuid not null unique references public.supplements(id) on delete cascade,
  evidence_by_outcome jsonb not null default '[]'::jsonb,
  safety_concerns jsonb not null default '[]'::jsonb,
  medication_interactions jsonb not null default '[]'::jsonb,   -- cautions only
  regulatory_warnings jsonb not null default '[]'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,                 -- only records actually retrieved (verified_retrieved)
  review_status text not null default 'ai_generated_unreviewed' check (review_status in ('none','ai_generated_unreviewed','human_reviewed')),
  ai_provider text,
  analysis_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger supplement_evidence_updated before update on public.supplement_evidence for each row execute function public.set_updated_at();

create table public.evidence_review_history (      -- append-only log of every evidence refresh attempt (including no-AI / no-records outcomes)
  id uuid primary key default gen_random_uuid(),
  supplement_id uuid not null references public.supplements(id) on delete cascade,
  run_by uuid references public.users(id) on delete set null,
  status text not null,
  message text,
  ai_provider text,
  retrieved_count int not null default 0,
  snapshot jsonb,
  created_at timestamptz not null default now()
);
create index evidence_review_history_sup_idx on public.evidence_review_history (supplement_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- experiences
-- ---------------------------------------------------------------------------------------------
create table public.supplement_experiences (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.users(id) on delete cascade,
  supplement_id uuid references public.supplements(id) on delete set null,
  supplement_slug text not null,
  supplement_name text not null,
  product_name text,
  ingredients_text text,
  reason_for_use text not null,                     -- a general reason; diagnoses and medication lists are never required
  duration text not null check (duration in ('lt_1_week','1_4_weeks','1_3_months','3_12_months','gt_12_months')),
  dosage text,
  frequency text,
  outcome text not null check (outcome in ('improved','no_change','worsened','unsure')),
  description text not null,
  side_effects text,
  other_changes text,
  display_anonymously boolean not null default true,
  consent_public_display boolean not null check (consent_public_display),
  consent_privacy_ack boolean not null check (consent_privacy_ack),
  status text not null default 'pending_review' check (status in ('pending_review','published','rejected','removed')),
  moderation_note text,
  screening_flags jsonb not null default '[]'::jsonb,
  text_hash text,                                   -- normalized text hash for duplicate detection
  evidence_note jsonb,
  label_image_path text,                            -- path inside the PRIVATE 'label-images' bucket; never exposed publicly
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  deleted_at timestamptz
);
create index experiences_author_idx on public.supplement_experiences (author_id, created_at desc);
create index experiences_public_idx on public.supplement_experiences (supplement_slug, created_at desc) where status = 'published' and deleted_at is null;
create index experiences_feed_idx on public.supplement_experiences (created_at desc) where status = 'published' and deleted_at is null;
create index experiences_status_idx on public.supplement_experiences (status, created_at);
create index experiences_hash_idx on public.supplement_experiences (author_id, supplement_slug, text_hash);
create trigger supplement_experiences_updated before update on public.supplement_experiences for each row execute function public.set_updated_at();

create table public.experience_outcomes (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.supplement_experiences(id) on delete cascade,
  outcome text not null check (outcome in ('improved','no_change','worsened','unsure')),
  duration text not null check (duration in ('lt_1_week','1_4_weeks','1_3_months','3_12_months','gt_12_months')),
  has_side_effects boolean not null default false,
  side_effects text,
  other_changes text,
  created_at timestamptz not null default now()
);
create index experience_outcomes_exp_idx on public.experience_outcomes (experience_id);

create table public.experience_disclosures (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.supplement_experiences(id) on delete cascade,
  type text not null default 'none' check (type in ('none','sponsored','free_product','affiliate','financial_incentive','other')),
  details text,
  created_at timestamptz not null default now(),
  check (type = 'none' or details is null or length(trim(details)) > 0)
);
create index experience_disclosures_exp_idx on public.experience_disclosures (experience_id);

create table public.experience_adverse_events (    -- private: never publicly readable; NOT an official regulatory report; no causation inferred
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.users(id) on delete cascade,
  experience_id uuid references public.supplement_experiences(id) on delete set null,
  supplement_slug text,
  supplement_name text not null,
  description text not null,
  severity text not null check (severity in ('mild','moderate','serious','life_threatening','unsure')),
  country text not null,
  seen_clinician boolean,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index adverse_events_author_idx on public.experience_adverse_events (author_id, created_at desc);
create index adverse_events_severity_idx on public.experience_adverse_events (severity, created_at desc);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users(id) on delete cascade,
  experience_id uuid not null references public.supplement_experiences(id) on delete cascade,
  reason text not null check (reason in ('fake_or_bot','undisclosed_sponsorship','dangerous_advice','personal_attack','unsupported_cure_claim','private_information','other')),
  details text,
  status text not null default 'open' check (status in ('open','in_review','resolved','dismissed')),
  note text,
  resolved_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (reporter_id, experience_id)
);
create index community_reports_exp_idx on public.community_reports (experience_id);
create index community_reports_status_idx on public.community_reports (status, created_at);
create trigger community_reports_updated before update on public.community_reports for each row execute function public.set_updated_at();

create table public.moderation_actions (           -- append-only; content is never altered by moderation, only status/note
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.supplement_experiences(id) on delete cascade,
  actor_id uuid references public.users(id) on delete set null,   -- null = automated hold
  action text not null,
  note text not null,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);
create index moderation_actions_exp_idx on public.moderation_actions (experience_id, created_at);
create index moderation_actions_created_idx on public.moderation_actions (created_at desc);

-- ---------------------------------------------------------------------------------------------
-- helpers, audit triggers, soft delete
-- ---------------------------------------------------------------------------------------------
create or replace function public.owns_experience(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.supplement_experiences x where x.id = e and x.author_id = auth.uid() and x.deleted_at is null)
$$;
revoke all on function public.owns_experience(uuid) from public;
grant execute on function public.owns_experience(uuid) to authenticated;

-- Direct-client changes are audited (status transitions only; no content). API writes are audited by the API itself (auth.uid() is null for the service role).
create or replace function public.audit_experience_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (tg_op = 'INSERT' or new.status is distinct from old.status or new.moderation_note is distinct from old.moderation_note) then
    insert into public.audit_logs (actor_id, action, target_type, target_id, before_state, after_state)
    values (auth.uid(), 'experience.' || lower(tg_op), 'experience', new.id::text,
            case when tg_op = 'UPDATE' then jsonb_build_object('status', old.status) end, jsonb_build_object('status', new.status));
  end if;
  return new;
end $$;
create trigger supplement_experiences_audit after insert or update on public.supplement_experiences for each row execute function public.audit_experience_change();

create or replace function public.audit_directory_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    insert into public.audit_logs (actor_id, action, target_type, target_id, after_state)
    values (auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name, new.id::text, jsonb_build_object('review_status', new.review_status));
  end if;
  return new;
end $$;
create trigger supplements_audit after insert or update on public.supplements for each row execute function public.audit_directory_change();
create trigger supplement_evidence_audit after insert or update on public.supplement_evidence for each row execute function public.audit_directory_change();

-- Owner soft delete: marks removed AND scrubs the text (original content is not retained for author-deleted posts).
create or replace function public.soft_delete_experience(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.supplement_experiences set status = 'removed', deleted_at = now(), description = '[deleted by author]', reason_for_use = '[deleted by author]',
    product_name = null, ingredients_text = null, dosage = null, frequency = null, side_effects = null, other_changes = null, text_hash = null,
    evidence_note = null, label_image_path = null, screening_flags = '[]'::jsonb, moderation_note = null
  where id = p_id and author_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'not found'; end if;
  update public.experience_outcomes set side_effects = null, other_changes = null, has_side_effects = false where experience_id = p_id;
  update public.experience_disclosures set details = null where experience_id = p_id;
end $$;
revoke all on function public.soft_delete_experience(uuid) from public;
grant execute on function public.soft_delete_experience(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- PUBLIC READ: views expose only published rows and safe columns
-- ---------------------------------------------------------------------------------------------
create view public.public_supplements as
  select s.slug, s.name, s.aliases, s.category, s.review_status, s.last_evidence_review,
         (select count(*) from public.supplement_experiences x where x.supplement_slug = s.slug and x.status = 'published' and x.deleted_at is null) as experience_count
  from public.supplements s where s.deleted_at is null;

create view public.public_supplement_evidence as
  select s.slug, e.evidence_by_outcome, e.safety_concerns, e.medication_interactions, e.regulatory_warnings, e.limitations, e.citations, e.review_status, e.updated_at
  from public.supplement_evidence e join public.supplements s on s.id = e.supplement_id where s.deleted_at is null;

create view public.public_experiences as
  select x.id, x.supplement_slug, x.supplement_name, x.product_name, x.reason_for_use, x.duration, x.dosage, x.frequency, x.outcome,
         x.description, x.side_effects, x.other_changes, x.evidence_note, x.created_at,
         case when x.display_anonymously then 'Anonymous' else coalesce(nullif(p.display_name, ''), 'Anonymous') end as author_display,
         coalesce(d.type, 'none') as disclosure_type, d.details as disclosure_details
  from public.supplement_experiences x
  left join public.profiles p on p.id = x.author_id
  left join public.experience_disclosures d on d.experience_id = x.id
  where x.status = 'published' and x.deleted_at is null;
-- (no author_id, email, text_hash, label_image_path, screening_flags or moderation_note in any public view)

revoke all on public.public_supplements, public.public_supplement_evidence, public.public_experiences from public;
grant select on public.public_supplements, public.public_supplement_evidence, public.public_experiences to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------------------------
alter table public.supplements enable row level security;
alter table public.supplement_ingredients enable row level security;
alter table public.supplement_products enable row level security;
alter table public.supplement_evidence enable row level security;
alter table public.evidence_review_history enable row level security;
alter table public.supplement_experiences enable row level security;
alter table public.experience_outcomes enable row level security;
alter table public.experience_disclosures enable row level security;
alter table public.experience_adverse_events enable row level security;
alter table public.community_reports enable row level security;
alter table public.moderation_actions enable row level security;

-- directory (public reference data) - alive rows only
create policy supplements_read on public.supplements for select to anon, authenticated using (deleted_at is null);
create policy supplements_staff_write on public.supplements for all to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));
create policy sup_ingredients_read on public.supplement_ingredients for select to anon, authenticated
  using (exists (select 1 from public.supplements s where s.id = supplement_id and s.deleted_at is null));
create policy sup_ingredients_staff on public.supplement_ingredients for all to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));
create policy sup_products_read on public.supplement_products for select to anon, authenticated using (deleted_at is null);
create policy sup_products_staff on public.supplement_products for all to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));
create policy sup_evidence_read on public.supplement_evidence for select to anon, authenticated
  using (exists (select 1 from public.supplements s where s.id = supplement_id and s.deleted_at is null));
create policy sup_evidence_staff on public.supplement_evidence for all to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));
create policy review_history_staff_read on public.evidence_review_history for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy review_history_staff_insert on public.evidence_review_history for insert to authenticated
  with check (public.has_role(array['admin','reviewer']) and run_by = auth.uid());

-- experiences: owners see/edit their own; anon has NO policy (public access only via public_experiences)
create policy exp_owner_select on public.supplement_experiences for select to authenticated using (author_id = auth.uid() and deleted_at is null);
create policy exp_owner_insert on public.supplement_experiences for insert to authenticated
  with check (author_id = auth.uid() and status = 'pending_review' and deleted_at is null);          -- screening/publishing happens server-side
create policy exp_owner_update on public.supplement_experiences for update to authenticated
  using (author_id = auth.uid() and deleted_at is null and status <> 'removed')
  with check (author_id = auth.uid() and status = 'pending_review' and deleted_at is null);          -- any owner edit returns to review
create policy exp_staff_select on public.supplement_experiences for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy exp_staff_update on public.supplement_experiences for update to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));
-- column-level privileges: clients can never set moderation/screening/evidence/image-path fields directly
revoke insert, update on public.supplement_experiences from authenticated;
grant insert (author_id, supplement_id, supplement_slug, supplement_name, product_name, ingredients_text, reason_for_use, duration, dosage, frequency,
              outcome, description, side_effects, other_changes, display_anonymously, consent_public_display, consent_privacy_ack, status, text_hash, label_image_path)
  on public.supplement_experiences to authenticated;
grant update (product_name, ingredients_text, reason_for_use, duration, dosage, frequency, outcome, description, side_effects, other_changes,
              display_anonymously, status, text_hash)
  on public.supplement_experiences to authenticated;

create policy exp_outcomes_owner on public.experience_outcomes for all to authenticated
  using (public.owns_experience(experience_id)) with check (public.owns_experience(experience_id));
create policy exp_outcomes_staff on public.experience_outcomes for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy exp_disclosures_owner on public.experience_disclosures for all to authenticated
  using (public.owns_experience(experience_id)) with check (public.owns_experience(experience_id));
create policy exp_disclosures_staff on public.experience_disclosures for select to authenticated using (public.has_role(array['admin','reviewer']));

create policy adverse_owner_select on public.experience_adverse_events for select to authenticated using (author_id = auth.uid() and deleted_at is null);
create policy adverse_owner_insert on public.experience_adverse_events for insert to authenticated with check (author_id = auth.uid());
create policy adverse_staff_select on public.experience_adverse_events for select to authenticated using (public.has_role(array['admin','reviewer']));

create policy reports_owner_select on public.community_reports for select to authenticated using (reporter_id = auth.uid());
create policy reports_owner_insert on public.community_reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
create policy reports_staff_select on public.community_reports for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy reports_staff_update on public.community_reports for update to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));

create policy modactions_staff_select on public.moderation_actions for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy modactions_staff_insert on public.moderation_actions for insert to authenticated
  with check (public.has_role(array['admin','reviewer']) and actor_id = auth.uid() and length(trim(note)) >= 3);
-- moderation_actions: no update/delete policies (append-only)

-- label images: private bucket only (also created in the core migration); owners read/write only their own folder via existing storage policies
update storage.buckets set public = false where id = 'label-images';


-- Directory seed: NAMES, slugs, aliases, category and ingredient names ONLY. No efficacy claims, statistics or citations.
-- Evidence tables stay empty and review_status = 'none' until a real evidence review runs. The slug 'check' is reserved.
insert into public.supplements (slug, name, aliases, category) values ('vitamin-d', 'Vitamin D', '["vitamin d3", "cholecalciferol", "d3"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('vitamin-c', 'Vitamin C', '["ascorbic acid"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('vitamin-b12', 'Vitamin B12', '["cobalamin", "cyanocobalamin", "methylcobalamin"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('vitamin-k2', 'Vitamin K2', '["menaquinone", "mk-7"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('vitamin-e', 'Vitamin E', '["tocopherol"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('folate', 'Folate', '["folic acid", "vitamin b9"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('biotin', 'Biotin', '["vitamin b7"]'::jsonb, 'vitamin') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('magnesium', 'Magnesium', '["magnesium glycinate", "magnesium citrate"]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('zinc', 'Zinc', '["zinc picolinate", "zinc gluconate"]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('iron', 'Iron', '["ferrous sulfate", "ferrous bisglycinate"]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('calcium', 'Calcium', '["calcium carbonate", "calcium citrate"]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('selenium', 'Selenium', '[]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('potassium', 'Potassium', '[]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('iodine', 'Iodine', '[]'::jsonb, 'mineral') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('melatonin', 'Melatonin', '[]'::jsonb, 'hormone') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('ashwagandha', 'Ashwagandha', '["withania somnifera", "indian ginseng"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('turmeric-curcumin', 'Turmeric / Curcumin', '["turmeric", "curcumin", "curcuma longa"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('omega-3', 'Omega-3 (Fish Oil)', '["fish oil", "epa dha", "krill oil", "cod liver oil"]'::jsonb, 'fatty acid') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('creatine', 'Creatine', '["creatine monohydrate"]'::jsonb, 'amino acid') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('probiotics', 'Probiotics', '["lactobacillus", "bifidobacterium", "gut bacteria"]'::jsonb, 'probiotic') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('st-johns-wort', 'St John''s Wort', '["hypericum perforatum"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('collagen', 'Collagen', '["collagen peptides", "hydrolyzed collagen"]'::jsonb, 'protein') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('coenzyme-q10', 'Coenzyme Q10', '["coq10", "ubiquinol", "ubiquinone"]'::jsonb, 'antioxidant') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('l-theanine', 'L-Theanine', '["theanine"]'::jsonb, 'amino acid') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('l-glutamine', 'L-Glutamine', '["glutamine"]'::jsonb, 'amino acid') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('l-arginine', 'L-Arginine', '["arginine"]'::jsonb, 'amino acid') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('5-htp', '5-HTP', '["5-hydroxytryptophan"]'::jsonb, 'amino acid') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('elderberry', 'Elderberry', '["sambucus nigra", "black elderberry"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('echinacea', 'Echinacea', '["echinacea purpurea"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('ginger', 'Ginger', '["zingiber officinale"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('garlic', 'Garlic', '["allium sativum", "aged garlic extract"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('ginseng', 'Ginseng', '["panax ginseng", "american ginseng"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('valerian', 'Valerian', '["valerian root", "valeriana officinalis"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('milk-thistle', 'Milk Thistle', '["silymarin", "silybum marianum"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('saw-palmetto', 'Saw Palmetto', '["serenoa repens"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('green-tea-extract', 'Green Tea Extract', '["egcg", "camellia sinensis"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('cinnamon', 'Cinnamon', '["cinnamomum"]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('berberine', 'Berberine', '[]'::jsonb, 'herbal') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('apple-cider-vinegar', 'Apple Cider Vinegar', '["acv"]'::jsonb, 'other') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('glucosamine-chondroitin', 'Glucosamine / Chondroitin', '["glucosamine", "chondroitin"]'::jsonb, 'other') on conflict (slug) do nothing;
insert into public.supplements (slug, name, aliases, category) values ('fiber-psyllium', 'Psyllium Husk', '["psyllium", "fiber supplement"]'::jsonb, 'fiber') on conflict (slug) do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'cholecalciferol' from public.supplements where slug = 'vitamin-d' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'ascorbic acid' from public.supplements where slug = 'vitamin-c' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'cobalamin' from public.supplements where slug = 'vitamin-b12' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'menaquinone' from public.supplements where slug = 'vitamin-k2' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'tocopherol' from public.supplements where slug = 'vitamin-e' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'folate' from public.supplements where slug = 'folate' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'biotin' from public.supplements where slug = 'biotin' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'magnesium' from public.supplements where slug = 'magnesium' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'zinc' from public.supplements where slug = 'zinc' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'iron' from public.supplements where slug = 'iron' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'calcium' from public.supplements where slug = 'calcium' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'selenium' from public.supplements where slug = 'selenium' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'potassium' from public.supplements where slug = 'potassium' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'iodine' from public.supplements where slug = 'iodine' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'melatonin' from public.supplements where slug = 'melatonin' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'withania somnifera' from public.supplements where slug = 'ashwagandha' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'curcumin' from public.supplements where slug = 'turmeric-curcumin' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'eicosapentaenoic acid' from public.supplements where slug = 'omega-3' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'docosahexaenoic acid' from public.supplements where slug = 'omega-3' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'creatine' from public.supplements where slug = 'creatine' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'lactobacillus' from public.supplements where slug = 'probiotics' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'bifidobacterium' from public.supplements where slug = 'probiotics' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'hypericum perforatum' from public.supplements where slug = 'st-johns-wort' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'collagen' from public.supplements where slug = 'collagen' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'ubiquinone' from public.supplements where slug = 'coenzyme-q10' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'theanine' from public.supplements where slug = 'l-theanine' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'glutamine' from public.supplements where slug = 'l-glutamine' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'arginine' from public.supplements where slug = 'l-arginine' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, '5-hydroxytryptophan' from public.supplements where slug = '5-htp' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'sambucus nigra' from public.supplements where slug = 'elderberry' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'echinacea' from public.supplements where slug = 'echinacea' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'zingiber officinale' from public.supplements where slug = 'ginger' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'allium sativum' from public.supplements where slug = 'garlic' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'panax ginseng' from public.supplements where slug = 'ginseng' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'valeriana officinalis' from public.supplements where slug = 'valerian' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'silymarin' from public.supplements where slug = 'milk-thistle' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'serenoa repens' from public.supplements where slug = 'saw-palmetto' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'epigallocatechin gallate' from public.supplements where slug = 'green-tea-extract' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'cinnamomum' from public.supplements where slug = 'cinnamon' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'berberine' from public.supplements where slug = 'berberine' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'acetic acid' from public.supplements where slug = 'apple-cider-vinegar' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'glucosamine' from public.supplements where slug = 'glucosamine-chondroitin' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'chondroitin sulfate' from public.supplements where slug = 'glucosamine-chondroitin' on conflict do nothing;
insert into public.supplement_ingredients (supplement_id, name) select id, 'psyllium' from public.supplements where slug = 'fiber-psyllium' on conflict do nothing;
