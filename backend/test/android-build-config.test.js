const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const appGradle = fs.readFileSync(path.join(root, 'app/build.gradle.kts'), 'utf8');
const rootGradle = fs.readFileSync(path.join(root, 'build.gradle.kts'), 'utf8');
const catalog = fs.readFileSync(path.join(root, 'gradle/libs.versions.toml'), 'utf8');
const api = fs.readFileSync(path.join(root, 'app/src/main/java/com/newgenchat/app/data/NewgenApi.kt'), 'utf8');

test('Android BuildConfig API URL is generated and sourced from Gradle property or environment', () => {
  assert.ok(appGradle.includes('buildConfig = true'));
  assert.ok(appGradle.includes('buildConfigField("String", "API_BASE_URL"'));
  assert.ok(appGradle.includes('gradleProperty("NEWGEN_API_BASE_URL")'));
  assert.ok(appGradle.includes('environmentVariable("NEWGEN_API_BASE_URL")'));
  assert.ok(api.includes('BuildConfig.API_BASE_URL'));
});

test('Android builds have a valid production API fallback when no local override is supplied', () => {
  assert.ok(appGradle.includes('defaultNewgenApiBaseUrl = "https://newgen-chat-sigma.vercel.app"'));
  assert.ok(appGradle.includes('.orElse(defaultNewgenApiBaseUrl)'));
  assert.ok(appGradle.includes('require(newgenApiBaseUrl.startsWith("https://"))'));
});

test('Android plugin aliases referenced by app module exist in version catalog', () => {
  assert.ok(appGradle.includes('alias(libs.plugins.android.application)'));
  assert.ok(appGradle.includes('alias(libs.plugins.kotlin.compose)'));
  assert.ok(catalog.includes('android-application ='));
  assert.ok(catalog.includes('kotlin-compose ='));
  assert.ok(appGradle.includes('alias(libs.plugins.kotlin.android)'));
  assert.ok(catalog.includes('kotlin-android ='));
  assert.ok(rootGradle.includes('alias(libs.plugins.kotlin.android) apply false'));
});

test('Android API coroutine dispatcher has an explicit runtime dependency', () => {
  assert.ok(appGradle.includes('implementation(libs.kotlinx.coroutines.android)'));
  assert.ok(catalog.includes('kotlinx-coroutines-android ='));
});
