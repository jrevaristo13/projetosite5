const { src, dest, watch, series, parallel } = require('gulp');
const sass = require('gulp-sass')(require('sass'));
const autoprefixer = require('gulp-autoprefixer');
const cleanCSS = require('gulp-clean-css');
const sourcemaps = require('gulp-sourcemaps');
const rename = require('gulp-rename');
const concat = require('gulp-concat');
const uglify = require('gulp-uglify');
const imagemin = require('gulp-imagemin');
const cache = require('gulp-cache');
const plumber = require('gulp-plumber');
const notify = require('gulp-notify');
const browserSync = require('browser-sync').create();
const gulpif = require('gulp-if');
const rev = require('gulp-rev');
const revCollector = require('gulp-rev-collector');
const htmlmin = require('gulp-htmlmin');
const fileinclude = require('gulp-file-include');
const purgecss = require('gulp-purgecss');
const terser = require('gulp-terser');

// Configurações
const paths = {
    sass: {
        src: 'src/sass/**/*.scss',
        dest: 'dist/css/'
    },
    js: {
        src: 'src/js/**/*.js',
        dest: 'dist/js/'
    },
    images: {
        src: 'src/images/**/*',
        dest: 'dist/images/'
    },
    fonts: {
        src: 'src/fonts/**/*',
        dest: 'dist/fonts/'
    },
    html: {
        src: 'src/html/**/*.html',
        dest: 'dist/'
    },
    watch: {
        sass: 'src/sass/**/*.scss',
        js: 'src/js/**/*.js',
        images: 'src/images/**/*',
        html: 'src/html/**/*.html'
    }
};

// Função para tratamento de erros
const onError = function(err) {
    notify.onError({
        title: "Gulp Error",
        message: "Error: <%= error.message %>"
    })(err);
    this.emit('end');
};

// Tarefa de compilação Sass
function compileSass() {
    return src(paths.sass.src)
        .pipe(plumber({ errorHandler: onError }))
        .pipe(sourcemaps.init())
        .pipe(sass({ outputStyle: 'expanded' }).on('error', sass.logError))
        .pipe(autoprefixer({
            cascade: false,
            overrideBrowserslist: ['last 2 versions', '> 1%', 'ie >= 11']
        }))
        .pipe(sourcemaps.write('.'))
        .pipe(dest(paths.sass.dest))
        .pipe(browserSync.stream());
}

// Tarefa de minificação CSS
function minifyCSS() {
    return src(paths.sass.dest + 'main.css')
        .pipe(cleanCSS({ compatibility: 'ie8' }))
        .pipe(rename({ suffix: '.min' }))
        .pipe(dest(paths.sass.dest))
        .pipe(notify({ message: 'CSS minificado com sucesso!' }));
}

// Tarefa de concatenação e minificação JS
function processJS() {
    return src(paths.js.src)
        .pipe(plumber({ errorHandler: onError }))
        .pipe(sourcemaps.init())
        .pipe(concat('main.js'))
        .pipe(sourcemaps.write('.'))
        .pipe(dest(paths.js.dest))
        .pipe(browserSync.stream());
}

function minifyJS() {
    return src(paths.js.dest + 'main.js')
        .pipe(terser({
            compress: {
                drop_console: true
            },
            output: {
                comments: false
            }
        }))
        .pipe(rename({ suffix: '.min' }))
        .pipe(dest(paths.js.dest))
        .pipe(notify({ message: 'JS minificado com sucesso!' }));
}

// Tarefa de otimização de imagens
function optimizeImages() {
    return src(paths.images.src)
        .pipe(cache(imagemin([
            imagemin.gifsicle({ interlaced: true }),
            imagemin.mozjpeg({ quality: 75, progressive: true }),
            imagemin.optipng({ optimizationLevel: 5 }),
            imagemin.svgo({
                plugins: [
                    { removeViewBox: true },
                    { cleanupIDs: false }
                ]
            })
        ])))
        .pipe(dest(paths.images.dest))
        .pipe(notify({ message: 'Imagens otimizadas com sucesso!' }));
}

// Tarefa de processamento de HTML
function processHTML() {
    return src(paths.html.src)
        .pipe(fileinclude({
            prefix: '@@',
            basepath: '@file'
        }))
        .pipe(dest(paths.html.dest));
}

function minifyHTML() {
    return src(paths.html.dest + '**/*.html')
        .pipe(htmlmin({
            collapseWhitespace: true,
            removeComments: true,
            minifyCSS: true,
            minifyJS: true
        }))
        .pipe(dest(paths.html.dest))
        .pipe(notify({ message: 'HTML minificado com sucesso!' }));
}

// Tarefa de purgar CSS (remove classes não utilizadas)
function purgeCSS() {
    return src(paths.sass.dest + 'main.css')
        .pipe(purgecss({
            content: [paths.html.dest + '**/*.html', paths.js.dest + '**/*.js'],
            defaultExtractor: content => content.match(/[\w-/:]+(?<!:)/g) || []
        }))
        .pipe(dest(paths.sass.dest))
        .pipe(notify({ message: 'CSS purgado com sucesso!' }));
}

// Tarefa de cache busting
function revision() {
    return src([paths.sass.dest + '**/*.css', paths.js.dest + '**/*.js'])
        .pipe(rev())
        .pipe(dest(paths.sass.dest))
        .pipe(rev.manifest())
        .pipe(dest('dist/rev'));
}

function collect() {
    return src(['dist/rev/*.json', paths.html.dest + '**/*.html'])
        .pipe(revCollector({
            replaceReved: true,
            dirReplacements: {
                'css': 'css',
                'js': 'js'
            }
        }))
        .pipe(dest(paths.html.dest));
}

// Tarefa de sincronização com BrowserSync
function browserSyncInit(done) {
    browserSync.init({
        server: {
            baseDir: 'dist'
        },
        port: 3000,
        open: true,
        notify: false
    });
    done();
}

// Tarefa de recarga do BrowserSync
function browserSyncReload(done) {
    browserSync.reload();
    done();
}

// Tarefa de observação de arquivos
function watchFiles() {
    watch(paths.watch.sass, series(compileSass, minifyCSS, purgeCSS));
    watch(paths.watch.js, series(processJS, minifyJS));
    watch(paths.watch.images, optimizeImages);
    watch(paths.watch.html, series(processHTML, minifyHTML, browserSyncReload));
}

// Tarefas de desenvolvimento
exports.dev = series(
    parallel(compileSass, processJS, optimizeImages, processHTML),
    browserSyncInit,
    watchFiles
);

// Tarefas de produção
exports.build = series(
    parallel(compileSass, processJS, optimizeImages, processHTML),
    parallel(minifyCSS, minifyJS, minifyHTML),
    purgeCSS,
    revision,
    collect
);

// Tarefa padrão
exports.default = series(
    parallel(compileSass, processJS, optimizeImages, processHTML),
    browserSyncInit,
    watchFiles
);