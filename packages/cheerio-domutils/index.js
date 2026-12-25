// Cheerio 1.2 and its selector engine still import isTag via domutils.
// domutils 4 moved this export to domhandler.
export * from 'domutils-current'
export { isTag } from 'domhandler'
