package example;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 만들어 낸 점검 이력 한 줄. */
@Entity
@Table(name = "inspection")
public class Inspection {
    @Id
    Long id;
    String building;
    String address;
    String grade;
    String memo;

    protected Inspection() {
    }

    Inspection(long id, String building, String address, String grade, String memo) {
        this.id = id;
        this.building = building;
        this.address = address;
        this.grade = grade;
        this.memo = memo;
    }
}
