import assert from "node:assert/strict";

// The pinned LG 3.2.6 packager uses fstream and temp only here. Replace
// the obsolete glob/rimraf dependency chain with Node 24 filesystem APIs.
export function patchPackager(bytes) {
  let source = bytes.toString("utf8").replace(/\r\n/g, "\n");
  function replace(before, after) {
    assert.equal(source.split(before).length, 2, "Unexpected LG packager source");
    source = source.replace(before, () => after);
  }
  replace("    CombinedStream = require('combined-stream'),\n", "");
  replace("    fstream = require('fstream'),\n", "");
  replace("    temp = require('temp'),\n", "    os = require('node:os'),\n    { Readable, pipeline } = require('node:stream'),\n");
  replace("    // tarFilterPack = require('./tar-filter-pack'),\n", "");
  replace(`                tmpDirPath = temp.path(ipkConfig.tmpPath);

                if (!fs.existsSync(tmpDirPath)) {
                    fs.mkdirSync(tmpDirPath);
                }
                next();`, `                try {
                    tmpDirPath = fs.mkdtempSync(path.join(os.tmpdir(), ipkConfig.tmpPath));
                    next();
                } catch (error) {
                    next(error);
                }`);
  replace(`        this.tempDir = temp.path({prefix: 'com.palm.ares.hermes.bdOpenwebOS'}) + '.d';
        log.verbose("package#createTmpDir()", "temp dir:", this.tempDir);
        mkdirp.mkdirp(this.tempDir).then(() => next()).catch(next);`, `        fs.mkdtemp(path.join(os.tmpdir(), 'com.palm.ares.hermes.bdOpenwebOS-'), (error, directory) => {
            if (error) return next(error);
            this.tempDir = directory;
            log.verbose("package#createTmpDir()", "temp dir:", directory);
            next();
        });`);
  replace(`            arStream = CombinedStream.create(),
            pkgFiles = [ 'control.tar.gz', 'data.tar.gz' ],
            ipkStream  = fstream.Writer(this.ipk);

        arStream.append(header + debBinary);
        pkgFiles.forEach(function(f) {
            const fpath = path.join(that.IpkDir, f),
                s = fstream.Reader({ path: fpath, type: 'File'}),
                stat = fs.statSync(fpath); // TODO: move to asynchronous processing

            arStream.append(arFileHeader(f, stat.size));
            arStream.append(s);
            if ((stat.size % 2) !== 0) {
                log.verbose("package#makeIpk()", 'adding a filler for file ' + f);
                arStream.append('\\n');
            }
        }, this);

        arStream.pipe(ipkStream);
        ipkStream.on('close', function() {
            setImmediate(next);
        });
        ipkStream.on('error', next);`, `            pkgFiles = [ 'control.tar.gz', 'data.tar.gz' ];

        async function* members() {
            yield Buffer.from(header + debBinary, 'ascii');
            for (const f of pkgFiles) {
                const fpath = path.join(that.IpkDir, f);
                const stat = await fs.promises.stat(fpath);
                yield Buffer.from(arFileHeader(f, stat.size), 'ascii');
                for await (const chunk of fs.createReadStream(fpath)) yield chunk;
                if (stat.size % 2 !== 0) yield Buffer.from('\\n');
            }
        }

        pipeline(Readable.from(members()), fs.createWriteStream(this.ipk, { flags: 'wx' }),
            error => setImmediate(next, error));`);
  return Buffer.from(source);
}
