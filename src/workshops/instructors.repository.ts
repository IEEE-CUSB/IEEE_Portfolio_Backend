import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Instructor } from './entities/instructor.entity';

@Injectable()
export class InstructorRepository {
    constructor(
        @InjectRepository(Instructor)
        private readonly  instructorRepository: Repository<Instructor>,
    ) {}

    async findAllSorted() : Promise<Instructor[]>{
        return this.instructorRepository.find({
            order: { name: 'ASC' },
        });
    }
    
    async findByIdWithWorkshops(id: string): Promise<Instructor | null> {
        return this.instructorRepository.findOne({
            where: { id },
            relations: ['workshops'],
        });
    }
}