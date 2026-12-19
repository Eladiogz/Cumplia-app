import type { CellObject } from "write-excel-file/node";

// Los textos de usuarios se escriben como celdas de TEXTO: nunca se interpretan
// como fórmulas aunque empiecen con "=" (sin riesgo de inyección de fórmulas).

export const NAVY = "#1F3A5F";

/**
 * Solo estilo (negrita, color, alineación…): `extra` no puede cambiar el valor ni el
 * tipo de la celda. Así un texto nunca pasa a fórmula y el tipo de la celda coincide
 * con su valor (write-excel-file ≥ 4.1.17 lo exige).
 */
type CellStyle = Partial<Omit<CellObject, "value" | "type">>;

export const header = (value: string): CellObject => ({
  value,
  type: String,
  fontWeight: "bold",
  textColor: "#FFFFFF",
  backgroundColor: NAVY,
  alignVertical: "center",
  wrap: true,
});

export const text = (value: string, extra: CellStyle = {}): CellObject => ({
  value,
  type: String,
  alignVertical: "top",
  wrap: true,
  ...extra,
});

export const num = (value: number, extra: CellStyle = {}): CellObject => ({
  value,
  type: Number,
  alignVertical: "top",
  align: "right",
  ...extra,
});
