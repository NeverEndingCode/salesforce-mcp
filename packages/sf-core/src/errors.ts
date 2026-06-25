export class SfCliError extends Error {
  constructor(
    message: string,
    public readonly command: string[],
    public readonly stderr: string,
    public readonly exitCode: number | null,
  ) {
    super(message);
    this.name = 'SfCliError';
  }
}

export class ProductionWriteBlockedError extends Error {
  constructor(public readonly targetOrg: string, public readonly attemptedArgs: string[]) {
    super(
      `Refusing to run "sf ${attemptedArgs.join(' ')}" against "${targetOrg}": this org is classified as Production and only read-only sf commands are permitted against Production orgs.`,
    );
    this.name = 'ProductionWriteBlockedError';
  }
}
