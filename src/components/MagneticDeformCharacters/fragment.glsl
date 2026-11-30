// OpenGL Shading Language
// テクスチャサンプリング 各ピクセルの最終的な色を決定する処理  ... 軽量化を優先してシンプルに構成
// 変化点に色収差(RGBシフト)を加えてクオリティアップを図ってみる
uniform sampler2D uTexture;// 2D Canvasから生成した文字テクスチャ
//uniform float uStrength;
varying vec2 vUv;// vertex 頂点シェーダーからの補間値 UV座標

void main() {
  // 変形の程度に応じて色収差を発生
  // UV座標に対応するテクスチャ上のピクセル色を取得
  //vec2 uv = vUv;
  vec4 color = texture2D( uTexture, vUv );
  // 取得したrgbaカラーをそのまま出力する
  gl_FragColor = color;
}