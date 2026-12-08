import {
  Column,
  CreateDateColumn,
  Entity,
  OneToOne,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from '../../categories/entities/category.entity';
import { CommitteeMember } from './committee-member.entity';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';
@Entity('committees')
export class Committee {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  @Column({ type: 'text' })
  about!: string;

  @Column('uuid')
  category_id!: string;
  
  @Column({ type: 'uuid', nullable: true, unique: true })
  org_unit_id!: string | null;

  @OneToOne(() => OrgUnit, (orgUnit) => orgUnit.committee, {
    nullable: true,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })

  @JoinColumn({ name: 'org_unit_id' })
  orgUnit!: OrgUnit | null;

  @ManyToOne(() => Category, (category) => category.committees, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })

  @JoinColumn({ name: 'category_id' })
  category!: Category;

  @OneToMany(() => CommitteeMember, (member) => member.committee)
  members!: CommitteeMember[];

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
