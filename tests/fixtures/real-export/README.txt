Your Homaic record

This archive is your whole record, and it opens without Homaic.

things.csv
  Every thing in every house, one row each, with its Homaic id. Opens in any
  spreadsheet.

tables/
  Every table of your record that holds anything, as JSON, one file per
  table: your houses, things, the log, money, people, plans and documents.

files/
  Every original file, byte for byte, exactly as it was kept, by name:
  files/<house>/<thing>/ holds each thing's photos and documents.
  A file on no thing sits in its house's folder, and a file on no house
  in files/No house/.

index.html
  Open it in any browser to read the record: each house, its rooms, its
  things with their photos and documents (each linked to its file here), its
  history, and the people.

manifest.json
  What is in this archive: a count for every table, a SHA-256 checksum for
  every file in it, anything that was left out on purpose and why, and
  anything that could not be read.

Sample data is not included. Unresolved issues you logged about the
house's condition stay out unless you choose to include them. Photos and
files on your things are always in it, whatever an issue says about them.
