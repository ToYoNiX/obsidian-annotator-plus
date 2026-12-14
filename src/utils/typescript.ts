/** Similar to Required<T>, but only makes the specified properties (Prop) required */
export type PropRequired<T, Prop extends keyof T> = T & Pick<Required<T>, Prop>;
