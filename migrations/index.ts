import * as migration_20261031_201851_initial from './20261031_201851_initial';
import * as migration_20261031_202836_add_resources_and_project_category from './20261031_202836_add_resources_and_project_category';
import * as migration_20261107_000000_add_project_category from './20261107_000000_add_project_category';
import * as migration_20261108_205048 from './20261108_205048';
import * as migration_20261108_212241_add_header from './20261108_212241_add_header';
import * as migration_20261114_000000_staff_access from './20261114_000000_staff_access';
import * as migration_20261114_182046 from './20261114_182046';
import * as migration_20261114_193036_add_authors from './20261114_193036_add_authors';
import * as migration_20261114_194911_media_collections from './20261114_194911_media_collections';
import * as migration_20261114_213631_project_page_cleanup from './20261114_213631_project_page_cleanup';
import * as migration_20261114_213925_donate_color from './20261114_213925_donate_color';
import * as migration_20261121_194459 from './20261121_194459';
import * as migration_20261121_195605_footer_design from './20261121_195605_footer_design';
import * as migration_20261121_205557_add_technologies from './20261121_205557_add_technologies';
import * as migration_20261205_181550_add_storage_prefix from './20261205_181550_add_storage_prefix';
import * as migration_20261216_233005_payload_3_97_fk_names from './20261216_233005_payload_3_97_fk_names';
import * as migration_20261217_001343_trash from './20261217_001343_trash';
import * as migration_20261217_003447_drafts_projects_technologies from './20261217_003447_drafts_projects_technologies';
import * as migration_20261217_020000_donate_link from './20261217_020000_donate_link';
import * as migration_20261217_044752_content_types_and_audience from './20261217_044752_content_types_and_audience';
import * as migration_20261217_050000_starting_content_types from './20261217_050000_starting_content_types';

export const migrations = [
  {
    up: migration_20261031_201851_initial.up,
    down: migration_20261031_201851_initial.down,
    name: '20261031_201851_initial',
  },
  {
    up: migration_20261031_202836_add_resources_and_project_category.up,
    down: migration_20261031_202836_add_resources_and_project_category.down,
    name: '20261031_202836_add_resources_and_project_category',
  },
  {
    up: migration_20261107_000000_add_project_category.up,
    down: migration_20261107_000000_add_project_category.down,
    name: '20261107_000000_add_project_category',
  },
  {
    up: migration_20261108_205048.up,
    down: migration_20261108_205048.down,
    name: '20261108_205048',
  },
  {
    up: migration_20261108_212241_add_header.up,
    down: migration_20261108_212241_add_header.down,
    name: '20261108_212241_add_header',
  },
  {
    up: migration_20261114_000000_staff_access.up,
    down: migration_20261114_000000_staff_access.down,
    name: '20261114_000000_staff_access',
  },
  {
    up: migration_20261114_182046.up,
    down: migration_20261114_182046.down,
    name: '20261114_182046',
  },
  {
    up: migration_20261114_193036_add_authors.up,
    down: migration_20261114_193036_add_authors.down,
    name: '20261114_193036_add_authors',
  },
  {
    up: migration_20261114_194911_media_collections.up,
    down: migration_20261114_194911_media_collections.down,
    name: '20261114_194911_media_collections',
  },
  {
    up: migration_20261114_213631_project_page_cleanup.up,
    down: migration_20261114_213631_project_page_cleanup.down,
    name: '20261114_213631_project_page_cleanup',
  },
  {
    up: migration_20261114_213925_donate_color.up,
    down: migration_20261114_213925_donate_color.down,
    name: '20261114_213925_donate_color',
  },
  {
    up: migration_20261121_194459.up,
    down: migration_20261121_194459.down,
    name: '20261121_194459',
  },
  {
    up: migration_20261121_195605_footer_design.up,
    down: migration_20261121_195605_footer_design.down,
    name: '20261121_195605_footer_design',
  },
  {
    up: migration_20261121_205557_add_technologies.up,
    down: migration_20261121_205557_add_technologies.down,
    name: '20261121_205557_add_technologies',
  },
  {
    up: migration_20261205_181550_add_storage_prefix.up,
    down: migration_20261205_181550_add_storage_prefix.down,
    name: '20261205_181550_add_storage_prefix',
  },
  {
    up: migration_20261216_233005_payload_3_97_fk_names.up,
    down: migration_20261216_233005_payload_3_97_fk_names.down,
    name: '20261216_233005_payload_3_97_fk_names',
  },
  {
    up: migration_20261217_001343_trash.up,
    down: migration_20261217_001343_trash.down,
    name: '20261217_001343_trash',
  },
  {
    up: migration_20261217_003447_drafts_projects_technologies.up,
    down: migration_20261217_003447_drafts_projects_technologies.down,
    name: '20261217_003447_drafts_projects_technologies',
  },
  {
    up: migration_20261217_020000_donate_link.up,
    down: migration_20261217_020000_donate_link.down,
    name: '20261217_020000_donate_link',
  },
  {
    up: migration_20261217_044752_content_types_and_audience.up,
    down: migration_20261217_044752_content_types_and_audience.down,
    name: '20261217_044752_content_types_and_audience',
  },
  {
    up: migration_20261217_050000_starting_content_types.up,
    down: migration_20261217_050000_starting_content_types.down,
    name: '20261217_050000_starting_content_types',
  },
];
