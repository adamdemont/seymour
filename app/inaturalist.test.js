import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taxaFrom, ICONIC } from './inaturalist.js';

const body = { total_results: 4, results: [
  { id: 9083, rank: 'species', name: 'Cardinalis cardinalis', preferred_common_name: 'Northern Cardinal', iconic_taxon_name: 'Aves', conservation_status: { status_name: 'least concern' } },
  { id: 54573, rank: 'species', name: 'Cardinal flower', iconic_taxon_name: 'Plantae' },
  { id: 47170, rank: 'kingdom', name: 'Fungi', preferred_common_name: 'Fungi Including Lichens', iconic_taxon_name: 'Fungi', conservation_status: null },
  { id: 'x', name: 'No id', iconic_taxon_name: 'Aves' },
] };

test('iNaturalist: matches in the module\'s groups, with names, group, taxon number, page and IUCN status; nothing guessed', () => {
  const birds = taxaFrom(body, ICONIC.fauna);
  assert.deepEqual(birds, [{ id: 'inat-9083', name: 'Northern Cardinal', detail: 'Cardinalis cardinalis · Birds',
    values: { CommonName: 'Northern Cardinal', ScientificName: 'Cardinalis cardinalis', TaxonGroup: 'Birds', INaturalistTaxonID: '9083', InfoURL: 'https://www.inaturalist.org/taxa/9083', ConservationStatus: 'Least Concern' } }]);
  const plants = taxaFrom(body, ICONIC.flora);
  assert.equal(plants[0].values.CommonName, 'Cardinal flower', 'no common name: the scientific one');
  assert.equal('ConservationStatus' in plants[0].values, false);
  assert.equal(taxaFrom(body, ICONIC.fungi)[0].detail, 'Fungi · Fungi · kingdom');
  assert.deepEqual(taxaFrom({}, ICONIC.fauna), []);
  assert.deepEqual(taxaFrom({ results: 'nope' }, ICONIC.fauna), []);
});
