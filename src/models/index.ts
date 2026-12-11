import { sequelize } from '../config/db.config';
import { User } from './user.model';
import { Document } from './document.model';
import { ChatMessage } from './chat-message.model';

User.hasMany(Document, { foreignKey: 'userId', as: 'documents', onDelete: 'CASCADE' });
Document.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(ChatMessage, { foreignKey: 'userId', as: 'chatMessages', onDelete: 'CASCADE' });
ChatMessage.belongsTo(User, { foreignKey: 'userId', as: 'user' });

export type { CitationItem } from './chat-message.model';
export { sequelize, User, Document, ChatMessage };
