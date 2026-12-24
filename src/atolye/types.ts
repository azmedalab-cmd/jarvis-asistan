/** Atölye'nin ana süreç, işçi ve ekran arasında gidip gelen verileri */

export interface Credit {
  name: string;
  author: string;
  /** "CC Attribution" gibi */
  license: string;
  link: string;
}

export interface Found extends Credit {
  id: string;
  triangles: number;
  /** Ayrı parça sayısı; 1 ise model parçalarına ayrılamaz. */
  parts: number;
  /** Küçük resim (`data:`); alınamadıysa boş */
  thumb: string;
  /** Daha önce indirilmiş; internet gerekmez. */
  saved: boolean;
}

export interface Search {
  /** Adı aranana uyanlar, en uygunu başta, en çok üç tane */
  found: Found[];
  /** Hiçbiri uymuyorsa, sorulmadan gösterilmeyecek yakın sonuçlar */
  near: Found[];
}

export type FileKind = "glb" | "obj" | "stl";

export interface PartData {
  name: string;
  /** Parçanın kendi ortasına göre */
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
  /** Keskin kenarların uçları, ikişer ikişer */
  edges: Float32Array;
  center: [number, number, number];
  /** Kutunun yarısı */
  half: [number, number, number];
  /** Adı biliniyorsa ne işe yaradığı */
  note?: string;
}

/** En uzun kenarı 1 olan, ortası sıfırda bir model */
export interface ModelData {
  parts: PartData[];
  triangles: number;
}

export type WorkerAsk = { id: number; kind: FileKind; bytes: ArrayBuffer; budget: number };
export type WorkerAnswer = { id: number; model: ModelData } | { id: number; error: string };
