// Loads every language's department words for the unit tests.
import { WORD_LANGS, loadCategoryWords } from '../../js/category.js';
await Promise.all(WORD_LANGS.map(loadCategoryWords));
