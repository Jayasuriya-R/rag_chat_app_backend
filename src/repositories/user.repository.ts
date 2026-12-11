import { CrudRepository } from './crud.repository';
import { User } from '../models';

export class UserRepository extends CrudRepository<User> {
  constructor() {
    super(User);
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.model.findOne({ where: { email: email.trim().toLowerCase() } });
  }
}
