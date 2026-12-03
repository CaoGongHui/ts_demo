export interface ApiResponse<T> {
    data: T;
}

export type CreateInput<T, SystemKeys extends keyof T> = Omit<T, SystemKeys>;

export type PatchInput<T, LockedKeys extends keyof T> = Partial<Omit<T, LockedKeys>>;

export type DirtyFlags<T extends Record<string, unknown>> = {
    [K in keyof T]?: boolean;
};

export type AwaitedResult<T> = T extends PromiseLike<infer U> ? AwaitedResult<U> : T;