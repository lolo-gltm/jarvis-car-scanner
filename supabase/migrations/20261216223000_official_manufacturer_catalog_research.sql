-- Official manufacturer research for the JARVIS automotive catalog.
-- Search results are restricted by official_domains and only cited official URLs may populate technical data.

alter table public.brands
  add column if not exists official_domains text[] not null default '{}'::text[];

alter table public.versions
  add column if not exists source_name text,
  add column if not exists source_url text;

update public.brands set official_domains = array['bmw.com','press.bmwgroup.com','bmwgroup.com'] where name='BMW';
update public.brands set official_domains = array['mercedes-benz.com','media.mercedes-benz.com','group.mercedes-benz.com'] where name='Mercedes-Benz';
update public.brands set official_domains = array['audi.com','audi-mediacenter.com'] where name='Audi';
update public.brands set official_domains = array['volkswagen.com','volkswagen-newsroom.com'] where name='Volkswagen';
update public.brands set official_domains = array['global.toyota','toyota.com'] where name='Toyota';
update public.brands set official_domains = array['global.honda','honda.com'] where name='Honda';
update public.brands set official_domains = array['ford.com','media.ford.com'] where name='Ford';
update public.brands set official_domains = array['chevrolet.com','media.gm.com'] where name='Chevrolet';
update public.brands set official_domains = array['nissan-global.com','global.nissannews.com'] where name='Nissan';
update public.brands set official_domains = array['peugeot.com','media.stellantis.com'] where name='Peugeot';
update public.brands set official_domains = array['renault.com','renaultgroup.com'] where name='Renault';
update public.brands set official_domains = array['fiat.com','media.stellantis.com'] where name='Fiat';
update public.brands set official_domains = array['porsche.com','newsroom.porsche.com'] where name='Porsche';
update public.brands set official_domains = array['hyundai.com','hyundai.news'] where name='Hyundai';
update public.brands set official_domains = array['kia.com','worldwide.kia.com'] where name='Kia';
update public.brands set official_domains = array['mazda.com','newsroom.mazda.com'] where name='Mazda';
update public.brands set official_domains = array['volvocars.com','media.volvocars.com'] where name='Volvo';
update public.brands set official_domains = array['tesla.com'] where name='Tesla';
update public.brands set official_domains = array['jeep.com','media.stellantis.com'] where name='Jeep';
update public.brands set official_domains = array['subaru.com','media.subaru.com'] where name='Subaru';
update public.brands set official_domains = array['mitsubishi-motors.com','mitsubishi-motors.co.jp'] where name='Mitsubishi';
update public.brands set official_domains = array['globalsuzuki.com','suzuki.co.jp'] where name='Suzuki';
update public.brands set official_domains = array['lexus.com','pressroom.lexus.com'] where name='Lexus';
update public.brands set official_domains = array['landrover.com','media.landrover.com'] where name='Land Rover';
update public.brands set official_domains = array['citroen.com','media.stellantis.com'] where name='Citroën';
update public.brands set official_domains = array['skoda-auto.com','skoda-storyboard.com'] where name='Škoda';
update public.brands set official_domains = array['isuzu.co.jp','isuzu-global.com'] where name='Isuzu';
update public.brands set official_domains = array['cheryinternational.com'] where name='Chery';
update public.brands set official_domains = array['byd.com'] where name='BYD';

insert into public.catalog_sources(name,publisher,url,market,source_type,license_notes)
select b.name || ' · official website', b.name,
       'https://' || b.official_domains[1] || '/',
       'Global / official manufacturer website',
       'manufacturer',
       'Official manufacturer domain allowlisted for automatic technical research. Only cited pages from this brand allowlist may populate catalog values.'
from public.brands b
where coalesce(array_length(b.official_domains,1),0)>0
on conflict(name) do nothing;
