/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {Config} from '../Config'
import {AliasAlreadyExisting, FunctionPluginValidationError, ProtectedFunctionError} from '../errors'
import {HyperFormula} from '../HyperFormula'
import {TranslationSet} from '../i18n'
import {Maybe} from '../Maybe'
import {Interpreter} from './Interpreter'
import {
  FunctionMetadata,
  FunctionPlugin,
  FunctionPluginDefinition,
  PluginArraySizeFunctionType,
  PluginFunctionType
} from './plugin/FunctionPlugin'
import {IndirectPlugin} from './plugin/IndirectPlugin'
import {VersionPlugin} from './plugin/VersionPlugin'

export type FunctionTranslationsPackage = Record<string, TranslationSet>

function validateAndReturnMetadataFromName(functionId: string, plugin: FunctionPluginDefinition): FunctionMetadata {
  let entry = plugin.implementedFunctions[functionId]
  const key = plugin.aliases?.[functionId]
  if (key !== undefined) {
    if (entry !== undefined) {
      throw new AliasAlreadyExisting(functionId, plugin.name)
    }
    entry = plugin.implementedFunctions[key]
  }
  if (entry === undefined) {
    throw FunctionPluginValidationError.functionNotDeclaredInPlugin(functionId, plugin.name)
  }

  return entry
}

export class FunctionRegistry {
  public static plugins: Map<string, FunctionPluginDefinition> = new Map()

  private static readonly _protectedPlugins: Map<string, FunctionPluginDefinition | undefined> = new Map([
    ['VERSION', VersionPlugin],
    ['OFFSET', undefined],
  ])
  private readonly instancePlugins: Map<string, FunctionPluginDefinition>
  private readonly functions: Map<string, [string, FunctionPlugin]> = new Map()
  private readonly arraySizeFunctions: Map<string, [string, FunctionPlugin]> = new Map()
  private readonly volatileFunctions: Set<string> = new Set()
  private readonly arrayFunctions: Set<string> = new Set()
  private readonly structuralChangeFunctions: Set<string> = new Set()
  /**
   * Functions implemented by {@link IndirectPlugin} or a subclass of it, under any id: they find the cells they read
   * while they run. Each is also in {@link structuralChangeFunctions}.
   */
  private readonly functionsReadingCellsAtRuntime: Set<string> = new Set()
  private readonly functionsWhichDoesNotNeedArgumentsToBeComputed: Set<string> = new Set()
  private readonly functionsMetadata: Map<string, FunctionMetadata> = new Map()

  constructor(private config: Config) {
    if (config.functionPlugins.length > 0) {
      this.instancePlugins = new Map()
      for (const plugin of config.functionPlugins) {
        FunctionRegistry.loadPluginFunctions(plugin, this.instancePlugins)
      }
    } else {
      this.instancePlugins = new Map(FunctionRegistry.plugins)
    }

    for (const [functionId, plugin] of FunctionRegistry.protectedFunctions()) {
      FunctionRegistry.loadFunctionUnprotected(plugin, functionId, this.instancePlugins)
    }

    for (const [functionId, plugin] of this.instancePlugins.entries()) {
      this.categorizeFunction(functionId, plugin, validateAndReturnMetadataFromName(functionId, plugin))
    }
  }

  public static registerFunctionPlugin(plugin: FunctionPluginDefinition, translations?: FunctionTranslationsPackage): void {
    this.loadPluginFunctions(plugin, this.plugins)
    if (translations !== undefined) {
      this.loadTranslations(translations)
    }
  }

  public static registerFunction(functionId: string, plugin: FunctionPluginDefinition, translations?: FunctionTranslationsPackage): void {
    this.loadPluginFunction(plugin, functionId, this.plugins)
    if (translations !== undefined) {
      this.loadTranslations(translations)
    }
  }

  public static unregisterFunction(functionId: string): void {
    if (this.functionIsProtected(functionId)) {
      throw ProtectedFunctionError.cannotUnregisterFunctionWithId(functionId)
    }
    this.plugins.delete(functionId)
  }

  public static unregisterFunctionPlugin(plugin: FunctionPluginDefinition): void {
    for (const protectedPlugin of this.protectedPlugins()) {
      if (protectedPlugin === plugin) {
        throw ProtectedFunctionError.cannotUnregisterProtectedPlugin()
      }
    }
    for (const [functionId, registeredPlugin] of this.plugins.entries()) {
      if (registeredPlugin === plugin) {
        this.plugins.delete(functionId)
      }
    }
  }

  public static unregisterAll(): void {
    this.plugins.clear()
  }

  public static getRegisteredFunctionIds(): string[] {
    return [
      ...Array.from(this.plugins.keys()),
      ...Array.from(this._protectedPlugins.keys())
    ]
  }

  public static getPlugins(): FunctionPluginDefinition[] {
    return Array.from(new Set(this.plugins.values()).values())
  }

  public static getFunctionPlugin(functionId: string): Maybe<FunctionPluginDefinition> {
    if (this.functionIsProtected(functionId)) {
      return undefined
    } else {
      return this.plugins.get(functionId)
    }
  }

  public static functionIsProtected(functionId: string) {
    return this._protectedPlugins.has(functionId)
  }

  private static loadTranslations(translations: FunctionTranslationsPackage) {
    const registeredLanguages = new Set(HyperFormula.getRegisteredLanguagesCodes())
    Object.keys(translations).forEach(code => {
      if (registeredLanguages.has(code)) {
        HyperFormula.getLanguage(code).extendFunctions(translations[code])
      }
    })
  }

  private static loadPluginFunctions(plugin: FunctionPluginDefinition, registry: Map<string, FunctionPluginDefinition>): void {
    Object.keys(plugin.implementedFunctions).forEach((functionName) => {
      this.loadPluginFunction(plugin, functionName, registry)
    })
    if (plugin.aliases !== undefined) {
      Object.keys(plugin.aliases).forEach((functionName) => {
        this.loadPluginFunction(plugin, functionName, registry)
      })
    }
  }

  private static loadPluginFunction(plugin: FunctionPluginDefinition, functionId: string, registry: Map<string, FunctionPluginDefinition>): void {
    if (this.functionIsProtected(functionId)) {
      throw ProtectedFunctionError.cannotRegisterFunctionWithId(functionId)
    } else {
      this.loadFunctionUnprotected(plugin, functionId, registry)
    }
  }

  /**
   * Handles deprecated metadata properties.
   */
  private static handleDeprecatedMetadata(functionId: string, metadata: FunctionMetadata): void {
    if (metadata && metadata.arrayFunction !== undefined) {
      console.warn(`${functionId}: 'arrayFunction' parameter is deprecated since 3.1.0; Use 'enableArrayArithmeticForArguments' instead.`)
      metadata.enableArrayArithmeticForArguments = metadata.arrayFunction
    }

    if (metadata && metadata.arraySizeMethod !== undefined) {
      console.warn(`${functionId}: 'arraySizeMethod' parameter is deprecated since 3.1.0; Use 'sizeOfResultArrayMethod' instead.`)
      metadata.sizeOfResultArrayMethod = metadata.arraySizeMethod
    }
  }

  /**
   * Loads a function into the registry.
   */
  private static loadFunctionUnprotected(plugin: FunctionPluginDefinition, functionId: string, registry: Map<string, FunctionPluginDefinition>): void {
    const metadata = validateAndReturnMetadataFromName(functionId, plugin)
    const methodName = metadata.method

    this.handleDeprecatedMetadata(functionId, metadata)

    if (Object.prototype.hasOwnProperty.call(plugin.prototype, methodName)) {
      registry.set(functionId, plugin)
    } else {
      throw FunctionPluginValidationError.functionMethodNotFound(methodName, plugin.name)
    }
  }

  private static* protectedFunctions(): IterableIterator<[string, FunctionPluginDefinition]> {
    for (const [functionId, plugin] of this._protectedPlugins) {
      if (plugin !== undefined) {
        yield [functionId, plugin]
      }
    }
  }

  private static* protectedPlugins(): IterableIterator<FunctionPluginDefinition> {
    for (const [, plugin] of this._protectedPlugins) {
      if (plugin !== undefined) {
        yield plugin
      }
    }
  }

  public initializePlugins(interpreter: Interpreter): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const instances: any[] = []
    for (const [functionId, plugin] of this.instancePlugins.entries()) {
      let foundPluginInstance = instances.find(pluginInstance => pluginInstance instanceof plugin)
      if (foundPluginInstance === undefined) {
        foundPluginInstance = new plugin(interpreter)
        instances.push(foundPluginInstance)
      }
      const metadata = validateAndReturnMetadataFromName(functionId, plugin)
      const methodName = metadata.method
      this.functions.set(functionId, [methodName, foundPluginInstance])
      const arraySizeMethodName = metadata.sizeOfResultArrayMethod
      if (arraySizeMethodName !== undefined) {
        this.arraySizeFunctions.set(functionId, [arraySizeMethodName, foundPluginInstance])
      }
    }
  }

  public getFunctionPlugin(functionId: string): Maybe<FunctionPluginDefinition> {
    if (FunctionRegistry.functionIsProtected(functionId)) {
      return undefined
    }
    return this.instancePlugins.get(functionId)
  }

  /**
   * Returns the id a function is registered as an alias of (`plugin.aliases`), or the id itself
   * when it is not an alias. The license capability table lists canonical names only, so both the
   * interpreter and the function metadata API resolve an id through this before consulting it:
   * calling a gated function through its alias must be gated exactly like calling it by name.
   *
   * @param {string} functionId - the id as registered, which may be an alias
   */
  public getCanonicalFunctionId(functionId: string): string {
    return this.getFunctionPlugin(functionId)?.aliases?.[functionId] ?? functionId
  }

  /**
   * Returns the ids of all functions the function-metadata API (`getAvailableFunctions`/`getFunctionDetails`)
   * should describe: every function registered in this instance (aliases and any custom/user-registered functions
   * included), plus the protected ids (e.g. `VERSION`, `OFFSET`). `instancePlugins` already contains `VERSION`
   * (the constructor loads any protected id that has a plugin, unprotected, so it can be executed), but not
   * `OFFSET` (it has no plugin at all — it is transformed at parse time). Appending
   * `FunctionRegistry._protectedPlugins`'s keys explicitly covers both uniformly instead of relying on the
   * constructor's incidental loading; de-duplicated via `Set` because `VERSION` would otherwise be listed twice
   * (once from `instancePlugins`, once from `_protectedPlugins`). A user can see these ids via
   * `getAvailableFunctions`/`getFunctionDetails` even though they can never be unregistered (HF-249).
   *
   * Callability is the whole rule: omitting an id would hide a working function from a function picker. Whether a
   * listed id is *described as* a built-in depends on whether a catalogue entry exists for that id.
   */
  public getListableFunctionIds(): string[] {
    return Array.from(new Set([...this.instancePlugins.keys(), ...FunctionRegistry._protectedPlugins.keys()]))
  }

  public getFunction(functionId: string): Maybe<PluginFunctionType> {
    const pluginEntry = this.functions.get(functionId)
    if (pluginEntry !== undefined && this.config.translationPackage.isFunctionTranslated(functionId)) {
      const [pluginFunction, pluginInstance] = pluginEntry
      return (ast, state) => (pluginInstance as any as Record<string, PluginFunctionType>)[pluginFunction](ast, state)
    } else {
      return undefined
    }
  }

  public getArraySizeFunction(functionId: string): Maybe<PluginArraySizeFunctionType> {
    const pluginEntry = this.arraySizeFunctions.get(functionId)
    if (pluginEntry !== undefined && this.config.translationPackage.isFunctionTranslated(functionId)) {
      const [pluginArraySizeFunction, pluginInstance] = pluginEntry
      return (ast, state) => (pluginInstance as any as Record<string, PluginArraySizeFunctionType>)[pluginArraySizeFunction](ast, state)
    } else {
      return undefined
    }
  }

  public getMetadata(functionId: string): Maybe<FunctionMetadata> {
    return this.functionsMetadata.get(functionId)
  }

  public getPlugins(): FunctionPluginDefinition[] {
    const plugins: Set<FunctionPluginDefinition> = new Set()
    for (const [functionId, plugin] of this.instancePlugins) {
      if (!FunctionRegistry.functionIsProtected(functionId)) {
        plugins.add(plugin)
      }
    }
    return Array.from(plugins)
  }

  public getRegisteredFunctionIds(): string[] {
    return Array.from(this.functions.keys())
  }

  public doesFunctionNeedArgumentToBeComputed = (functionId: string): boolean => this.functionsWhichDoesNotNeedArgumentsToBeComputed.has(functionId)

  public isFunctionVolatile = (functionId: string): boolean => this.volatileFunctions.has(functionId)

  public isArrayFunction = (functionId: string): boolean => this.arrayFunctions.has(functionId)

  public isFunctionDependentOnSheetStructureChange = (functionId: string): boolean => this.structuralChangeFunctions.has(functionId)

  /**
   * Returns true if the function finds the cells it reads while it runs, so a formula that calls it may have runtime
   * dependencies.
   */
  public isFunctionReadingCellsAtRuntime = (functionId: string): boolean => this.functionsReadingCellsAtRuntime.has(functionId)

  /**
   * Adds a function to the sets the registry answers from (volatile, array, structure-dependent, reading cells at run
   * time), by its metadata and the plugin that implements it.
   */
  private categorizeFunction(functionId: string, plugin: FunctionPluginDefinition, functionMetadata: FunctionMetadata): void {
    if (functionMetadata.isVolatile) {
      this.volatileFunctions.add(functionId)
    }
    if (functionMetadata.enableArrayArithmeticForArguments) {
      this.arrayFunctions.add(functionId)
    }
    if (functionMetadata.doesNotNeedArgumentsToBeComputed) {
      this.functionsWhichDoesNotNeedArgumentsToBeComputed.add(functionId)
    }
    if (functionMetadata.isDependentOnSheetStructureChange) {
      this.structuralChangeFunctions.add(functionId)
    }
    if (plugin === IndirectPlugin || plugin.prototype instanceof IndirectPlugin) {
      // A function that reads cells by address text depends on the sheet structure, whatever its metadata says: that
      // is why INDIRECT declares it. The parser cache relies on this to look for these functions only in formulas that
      // depend on the sheet structure.
      this.structuralChangeFunctions.add(functionId)
      this.functionsReadingCellsAtRuntime.add(functionId)
    }
    this.functionsMetadata.set(functionId, functionMetadata)
  }
}
