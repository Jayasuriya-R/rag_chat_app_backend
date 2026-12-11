import { DestroyOptions, FindOptions, Model, ModelStatic, WhereOptions } from 'sequelize';
import { MakeNullishOptional } from 'sequelize/types/utils';

export class CrudRepository<T extends Model> {
  protected model: ModelStatic<T>;

  constructor(model: ModelStatic<T>) {
    this.model = model;
  }

  async create(data: MakeNullishOptional<T['_creationAttributes']>): Promise<T> {
    return this.model.create(data);
  }

  async findById(id: string | number): Promise<T | null> {
    return this.model.findByPk(id);
  }

  async findOne(options: FindOptions<T['_attributes']>): Promise<T | null> {
    return this.model.findOne(options);
  }

  async findAll(options?: FindOptions<T['_attributes']>): Promise<T[]> {
    return this.model.findAll(options);
  }

  async destroy(where: WhereOptions<T['_attributes']>): Promise<number> {
    const options: DestroyOptions<T['_attributes']> = { where };
    return this.model.destroy(options);
  }
}
