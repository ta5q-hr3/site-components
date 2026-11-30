/**
 * テキストを一度HTML Canvas へ描画し、Three.jsを使用して
 * テクスチャマテリアルとして操作します
 * 1. 2D Canvasでの文字画像生成
 * 2. Three.jsの初期化
 * 3. マウス・スクロールイベントの取得
 * Utility. 毎フレームのアニメーション更新
 */

import * as THREE from 'three';
// OpenGL Shading Language ...シェーダー
// Viteの ?raw suffixでGLSLファイルを文字列で取得する
import vertexShader from '@/components/magneticDeformCharacters/vertex.glsl?raw';
import fragmentShader from '@/components/MagneticDeformCharacters/fragment.glsl?raw';
//import { contain } from 'three/src/extras/TextureUtils.js';


// class -------------------------------------
// 演出実行対象が複数ある場合を想定して インスタンスで構築　
class MagneticDeformCharactersApp {

// //// Variables
private container: HTMLElement;
private scene: THREE.Scene;
private camera: THREE.PerspectiveCamera;
private renderer: THREE.WebGLRenderer;
private material: THREE.ShaderMaterial;
private mesh: THREE.Mesh;
// カーソル座標の管理  現在地/目標値
private mouse = new THREE.Vector2( -1000, -1000 );      // カーソル座標初期値 画面外
private targetMouse = new THREE.Vector2( -1000, -1000 );// イベントから受取る座標 画面外
// スクリーン上の2Dマウス座標を 3D空間の座標に変換する補助値
private raycaster = new THREE.Raycaster;
private planeZ = new THREE.Plane( new THREE.Vector3( 0, 0, 1 ), 0 );// z=0の平面
private currentScrollSpeed = 0;// スクロール速度
private lastScrollY = window.scrollY;// スクロール位置
// Extra  クリーンアップ用  イベントハンドラの参照
private onMouseMoveBound: (e: MouseEvent) => void;
private onScrollBound: () => void;
private onResizeBound: () => void;
private animationFrameId: number | null = null;


// //// Utility Methods ////
// ---------- 2D Canvasで文字テクスチャを生成する & Three.js用テクスチャへの変換
private createTextTexture( text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');// CanvasRenderingContext2D
  canvas.width = 2048;// 横長比率(4:1) で高解像度のcanvas
  canvas.height = 512;

  if (ctx) {
    ctx.clearRect( 0, 0, canvas.width, canvas.height );// 毎描画 初手でキャンバス全体をクリア
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 110px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // canvasの中央にtextを描画する
    ctx.fillText( text, canvas.width / 2, canvas.height / 2 );
  }
  // canvasの内容をテクスチャに変換。拡大縮小min/mag補間 を 線形フィルタLinearFilterに設定
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  // textが更新される場合を想定したフラグ
  texture.needsUpdate = true;
  return texture;
}

// ---------- イベント初期化
private initEvents() {
  const windowWidth = window.innerWidth;
  const windowHeight = window.innerHeight;
  window.addEventListener( 'mousemove', (e) => {
    const x = ( e.clientX / windowWidth ) * 2 - 1;
    const y = -( e.clientY / windowHeight ) * 2 + 1;
    this.raycaster.setFromCamera( new THREE.Vector2(x,y), this.camera );
    const target = new THREE.Vector3();
    this.raycaster.ray.intersectPlane( this.planeZ, target );

    this.targetMouse.set( target.x, target.y );
  });
  window.addEventListener( 'scroll', () => {
    const currentScrollY = window.scrollY;
    const delta = currentScrollY -this.lastScrollY;
    this.currentScrollSpeed = delta * 0.08;
    this.lastScrollY = currentScrollY;
  });
  window.addEventListener( 'resize', () => {
    this.camera.aspect = windowWidth / windowHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize( windowWidth, windowHeight );
  });
}

// ---------- マウス(カーソル)に合わせた演出実行
private animate = () => {
  this.animationFrameId = requestAnimationFrame( this.animate );
  // マウス座標に追従  慣性移動  現在座標から目標座標へ10%(0.1)ずつ近づける
  this.mouse.lerp( this.targetMouse, 0.1 );
  this.material.uniforms.uMouse.value.copy( this.mouse );
  // スクロール速度の収束 (ゴムのような反復と収束のある復元)
  this.currentScrollSpeed *= 0.88;
  //  閾値以下になったら0として演算する (ぴったり止める)
  if ( Math.abs( this.currentScrollSpeed ) < 0.0001 ) {
    this.currentScrollSpeed = 0;
  }
  this.material.uniforms.uScrollSpeed.value = this.currentScrollSpeed;
  // シーン・カメラ を基に描画(1フレーム)
  this.renderer.render( this.scene, this.camera );
}

// ---------- マウス(カーソル)移動時の処理: 画面座標(ピクセル)を3D空間の座標(z=0平面)に変換後、目標値にセットする
private handleMouseMove( e: MouseEvent ): void {
  // 座標変換  ブラウザ上の座標 → WebGLの座標(-1.0 ~ +1.0 の値)
  const ndcX = ( e.clientX / window.innerWidth ) * 2 -1;
  const ndcY = -( e.clientY / window.innerHeight ) * 2 +1;// Y軸は上がプラス...反転する
  // カメラから伸びる光線(ray cast)  と  メッシュのある平面Z=0 の交点
  this.raycaster.setFromCamera( new THREE.Vector2(ndcX, ndcY), this.camera );
  const intersectPoint = new THREE.Vector3();
  const hasHit = this.raycaster.ray.intersectPlane( this.planeZ, intersectPoint );
  // 交差するとき
  if (hasHit) {
    this.targetMouse.set( intersectPoint.x, intersectPoint.y );
  }
}

// ---------- スクロール時の処理: 前回からの移動量(delta)を基に スクロール速度を算出する
private handleScroll(): void {
  const currentScrollY = window.scrollY;
  const deltaY = currentScrollY - this.lastScrollY;
  // 急激な数値飛び対策  x係数で速度値を抑制
  this.currentScrollSpeed = deltaY * 0.08;
  this.lastScrollY = currentScrollY;
}

// ---------- ウィンドウリサイズ時の処理: カメラ比率とレンダラーサイズを変更後の画面サイズに追従させる
private handleResize(): void {
  const wd = window.innerWidth;
  const ht = window.innerHeight;
  this.camera.aspect = wd / ht;
  this.camera.updateProjectionMatrix();// 投影行列再計算  図形の歪み修正
  this.renderer.setSize( wd, ht );
  this.renderer.setPixelRatio( Math.min( window.devicePixelRatio, 2 ) );
}

// ---------- イベントリスナーの登録
private addEvents(): void {
  window.addEventListener( 'mousemove', this.onMouseMoveBound, { passive:true } );
  window.addEventListener( 'scroll', this.onScrollBound, { passive:true } );
  window.addEventListener( 'resize', this.onResizeBound );
}

// ---------- ページ離脱時にレンダー処理を停止する
public dispose(): void {
  if ( this.animationFrameId !== null ) {
    cancelAnimationFrame( this.animationFrameId );
  }
  window.removeEventListener( 'mousemove', this.onMouseMoveBound );
  window.removeEventListener( 'scroll', this.onScrollBound );
  window.removeEventListener( 'resize', this.onResizeBound );

  this.mesh.geometry.dispose();
  this.material.dispose();
  this.material.uniforms.uTexture.value?.dispose();
  this.renderer.dispose();

  if ( this.renderer.domElement.parentElement === this.container ) {
    this.container.removeChild( this.renderer.domElement );
  }
}

// ------------------------------


// //// Constructor //// 
//constructor( containerId: string ) {
//constructor() {
constructor( containerId = 'webgl-container' ) {
  // ウィンドウinnerサイズを取得 (以後 頻繁に使用するので...)
  const windowWidth = window.innerWidth;
  const windowHeight = window.innerHeight;

  //this.container = document.getElementById('webgl-container')!;
  // 取得に失敗時(画面に要素の配置がないとき)に処理停止
  const containerEl = document.getElementById(containerId);
  if (!containerEl) {
    console.warn(`[MagneticDeformCharacterApp] #${containerId} not found`);
    return;
  }
  this.container = containerEl;

  // シーン・カメラ・レンダラーの初期化 (Lowパフォーマンス最適化)
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera( 45, windowWidth / windowHeight, 0.1, 1000 );// 視野角45度, 現在ウィンドウの比率でアスペクト比指定, 描画距離:0.1~1000
  this.camera.position.z = 5;// カメラを少し手前に配置 ...平面の状態が見える感じ
  // パフォーマンス調整 WebGLレンダラーでの生成
  this.renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,// 背景透過 (CSSでの背景描画を見えるようにする)
    powerPreference: 'high-performance',// GPU優先 指定
  });
  this.renderer.setSize( windowWidth, windowHeight );
  this.renderer.setPixelRatio( Math.min(window.devicePixelRatio, 2) );// 高解像度画面への高負荷を防ぐ制限指定: ピクセル比の上限2
  // 生成したcanvasをDOMコンテナに追加
  this.container.appendChild( this.renderer.domElement );

  // テキスト描画用2D Canvasを生成  ...  2D Canvasで描いた文字のテクスチャ化
  const textTexture = this.createTextTexture("MAGNETIC DEFORMING");

  // シェーダーマテリアルの構築
  this.material = new THREE.ShaderMaterial({
    uniforms: {
      uTexture: {value: textTexture},
      uMouse: {value: new THREE.Vector2(0,0)},
      uStrength: {value: 0.8},//　磁気変形の強度
      uRadius: {value: 1.5},  // 磁気変形の影響範囲
      uScrollSpeed: {value: 0.0}// スクロール速度 初期値
    },
    vertexShader,    // ← OprnGL Shading Language  Vertex
    fragmentShader,  // ← Fragment Shader
    transparent: true,
    side: THREE.DoubleSide, // 両面描画 ... 裏面も見える
  });

  // PlaneGeometry 磁気変形演出をスムーズ化... 幅5,高さ1.4のエレメントを 横64x縦32に分割 メッシュ化
  const geometry = new THREE.PlaneGeometry( 4, 1.2, 64, 32 );
  this.mesh = new THREE.Mesh( geometry, this.material );
  this.scene.add( this.mesh );

  // イベントリスナー登録とアニメーションループ開始
  this.onMouseMoveBound = this.handleMouseMove.bind(this);
  this.onScrollBound = this.handleScroll.bind(this);
  this.onResizeBound = this.handleResize.bind(this);

  this.initEvents();
  this.animate();

}// constructor()


}// class KineticTypographyScene

// DOM読み込み完了後にインスタンスを起動
const app = new MagneticDeformCharactersApp();
//アプリケーションの起動
//new MagneticDeformCharactersApp();

//　画面を離れる際に計算リソースを解放する
window.addEventListener( 'beforeunload', () => {
  app.dispose();
});

