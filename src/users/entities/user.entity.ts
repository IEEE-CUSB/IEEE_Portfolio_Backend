import { Exclude } from 'class-transformer';
import { Role } from '../../roles/entities/role.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  @Column({ unique: true })
  username!: string;

  @Column({ unique: true })
  email!: string;

  @Column({ nullable: true, select: false }) // could be null for OAuth users
  @Exclude()
  password!: string;

  @Column('uuid')
  role_id!: string;

  /////////////////////////////
  // userrole ( Many to One)
  @ManyToOne(() => Role, (role) => role.users, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'role_id' })
  role!: Role;
  ////////////////////////////

  @Column({ type: 'varchar', nullable: true })
  image_url!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id!: string | null;

  @Column({ type: 'text', nullable: true })
  bio!: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone!: string | null;

  @Column()
  faculty!: string;

  @Column()
  university!: string;

  @Column({ type: 'int', width: 1 })
  academic_year!: number;

  @Column({ default: 'General' })
  major!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @Column({ default: false })
  verified_email!: boolean;

  @Column({ default: true })
  is_active!: boolean;

  @Column({ type: 'varchar', nullable: true, unique: true })
  github_id!: string | null;

  @Column({ type: 'varchar', nullable: true, unique: true })
  google_id!: string | null;

  @Column({ type: 'varchar', nullable: true })
  cv_file_key!: string | null;
}
